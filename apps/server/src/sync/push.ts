// POST /v1/sync/push (plan.md 6.3, 6.6) and processOps (simulate and seed reuse the op loop).
// Each op runs in its own transaction: receipt lookup, validation, insert of the PARSED op (zod trims names, so phone
// and server fold byte-identical payloads), receipt. The runtime's known sets and fold cache follow after each commit.
import { z } from 'zod';
import {
  apiError,
  PushRequest,
  sha256Hex,
  validateRawOpForServer,
  type Op,
  type OpResult,
  type PushResponse,
  type RejectCode,
} from '@khata/core';
import type { ServerDb } from '../db/db';
import { getServerEpoch } from '../db/schema';
import { publish } from '../events';
import { dropRuntime, runtimeFor, type Runtime } from './shopState';
import { conflictSummary, opSummary } from './summaries';

export type HandlerResult = { status: number; json: unknown };

/** Test-only fault injection: throw from beforeInsert to simulate a crash in the middle of a batch. */
export const pushFaults: { beforeInsert: ((op: Op) => void) | null } = { beforeInsert: null };

/** A client clock this far from the server's is reported to the console. */
const SKEW_REPORT_MS = 5 * 60 * 1000;

type ReceiptRow = { status: 'applied' | 'rejected'; server_seq: number | null; error_code: string | null; error_message: string | null };

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

/** The op's id if it can key a receipt (a string of sane length); else null (nothing is stored for such an op). */
function receiptKey(raw: unknown): string | null {
  const id = isRecord(raw) ? raw.opId : undefined;
  return typeof id === 'string' && id.length > 0 && id.length <= 100 ? id : null;
}

function rawType(raw: unknown): string {
  const t = isRecord(raw) ? raw.type : undefined;
  return typeof t === 'string' ? t.slice(0, 40) : 'unknown';
}

const rejected = (opId: string, code: RejectCode, message: string): OpResult => ({ opId, status: 'rejected', serverSeq: null, error: { code, message } });

function logSyncEvent(db: ServerDb, shopId: string, deviceId: string, kind: string, batchId: string | null, opId: string | null, detail: object | null): void {
  db.run('INSERT INTO sync_events (shop_id, device_id, at, kind, batch_id, op_id, detail) VALUES (?, ?, ?, ?, ?, ?, ?)', [
    shopId,
    deviceId,
    Date.now(),
    kind,
    batchId,
    opId,
    detail ? JSON.stringify(detail) : null,
  ]);
}

/** One op, one transaction (plan 6.3 step 3). Returns the result and the op to add to the runtime after commit. */
function processOne(db: ServerDb, rt: Runtime, shopId: string, authorDeviceId: string, raw: unknown, batchId: string): { result: OpResult; applied: (Op & { serverSeq: number }) | null } {
  const key = receiptKey(raw);
  const now = Date.now();
  const out = db.tx(() => {
    rt.catchUp(); // under the write lock: authoritative even if another process wrote ops
    if (key !== null) {
      const rc = db.get<ReceiptRow>('SELECT status, server_seq, error_code, error_message FROM op_receipts WHERE shop_id = ? AND op_id = ?', [shopId, key]);
      if (rc) {
        db.run('UPDATE op_receipts SET seen_count = seen_count + 1, last_seen_at = ? WHERE shop_id = ? AND op_id = ?', [now, shopId, key]);
        const result: OpResult =
          rc.status === 'applied'
            ? { opId: key, status: 'duplicate', serverSeq: rc.server_seq, error: null }
            : rejected(key, (rc.error_code ?? 'INVALID_SCHEMA') as RejectCode, rc.error_message ?? '');
        return { result, applied: null };
      }
    }
    const v = validateRawOpForServer(raw, rt.known, { authDeviceId: authorDeviceId, maxSeq: rt.maxSeq });
    if (!v.ok) {
      if (key !== null) {
        db.run(
          `INSERT INTO op_receipts (shop_id, op_id, device_id, status, server_seq, error_code, error_message, first_batch_id, first_seen_at, last_seen_at)
           VALUES (?, ?, ?, 'rejected', NULL, ?, ?, ?, ?, ?)`,
          [shopId, key, authorDeviceId, v.code, v.message, batchId, now, now],
        );
      }
      return { result: rejected(key ?? '', v.code, v.message), applied: null };
    }
    const op = v.op;
    pushFaults.beforeInsert?.(op);
    const row = db.get<{ server_seq: number }>(
      `INSERT INTO ops (shop_id, op_id, device_id, hlc, wall_time, known_seq, type, payload, v, batch_id, received_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING server_seq`,
      [shopId, op.opId, op.deviceId, op.hlc, op.wallTime, op.knownSeq, op.type, JSON.stringify(op.payload), op.v, batchId, now],
    );
    if (!row) throw new Error('ops insert returned no server_seq');
    db.run(
      `INSERT INTO op_receipts (shop_id, op_id, device_id, status, server_seq, error_code, error_message, first_batch_id, first_seen_at, last_seen_at)
       VALUES (?, ?, ?, 'applied', ?, NULL, NULL, ?, ?, ?)`,
      [shopId, op.opId, authorDeviceId, row.server_seq, batchId, now, now],
    );
    const result: OpResult = { opId: op.opId, status: 'applied', serverSeq: row.server_seq, error: null };
    return { result, applied: { ...op, serverSeq: row.server_seq } };
  });
  if (out.applied) rt.add(out.applied);
  return out;
}

/**
 * Validate and apply ops in array order, each in its own transaction, without storing a batch (used by push, simulate
 * and seed scripts). Publishes one `op` event per op and, if anything was applied, `conflict` events for new conflicts
 * and a `checksum` event. Throws on unexpected errors: ops committed before the error stay committed.
 */
export function processOps(db: ServerDb, shopId: string, authorDeviceId: string, rawOps: unknown[], batchId: string): OpResult[] {
  const rt = runtimeFor(db, shopId);
  const conflictsBefore = new Set(rt.fold().state.conflicts.keys());
  const results: OpResult[] = [];
  let applied = 0;
  for (const raw of rawOps) {
    const { result, applied: op } = processOne(db, rt, shopId, authorDeviceId, raw, batchId);
    results.push(result);
    if (op) applied++;
    if (result.status === 'rejected') logSyncEvent(db, shopId, authorDeviceId, 'op_rejected', batchId, result.opId || null, { code: result.error?.code });
    publish({
      kind: 'op',
      shopId,
      deviceId: authorDeviceId,
      opId: result.opId,
      type: op ? op.type : rawType(raw),
      status: result.status,
      serverSeq: result.serverSeq,
      code: result.error?.code ?? null,
      summary: op ? opSummary(op) : result.status === 'duplicate' ? 'Already saved' : `Rejected: ${result.error?.code ?? ''}`,
      at: Date.now(),
    });
  }
  if (applied > 0) {
    const after = rt.fold();
    for (const [id, c] of after.state.conflicts) {
      if (conflictsBefore.has(id)) continue;
      publish({ kind: 'conflict', shopId, conflictId: id, conflictKind: c.kind, summary: conflictSummary(c.kind), at: Date.now() });
    }
    publish({ kind: 'checksum', shopId, atSeq: after.atSeq, value: after.checksum, at: Date.now() });
  }
  return results;
}

function countResults(results: readonly OpResult[]): { applied: number; duplicates: number; rejected: number } {
  const n = { applied: 0, duplicates: 0, rejected: 0 };
  for (const r of results) {
    if (r.status === 'applied') n.applied++;
    else if (r.status === 'duplicate') n.duplicates++;
    else n.rejected++;
  }
  return n;
}

function deviceName(db: ServerDb, deviceId: string): string {
  return db.get<{ name: string }>('SELECT name FROM devices WHERE id = ?', [deviceId])?.name ?? deviceId;
}

/** A batch already stored with the same body: the stored response, replayed: true (plan 6.3 step 2). */
function replayStoredBatch(db: ServerDb, auth: { deviceId: string; shopId: string }, batchId: string, requestHash: string, epoch: string): PushResponse | 'hash_mismatch' | null {
  const row = db.get<{ device_id: string; request_hash: string; response_json: string }>(
    'SELECT device_id, request_hash, response_json FROM batches WHERE shop_id = ? AND batch_id = ?',
    [auth.shopId, batchId],
  );
  if (!row) return null;
  if (row.request_hash !== requestHash || row.device_id !== auth.deviceId) return 'hash_mismatch';
  db.run('UPDATE batches SET replay_count = replay_count + 1 WHERE shop_id = ? AND batch_id = ?', [auth.shopId, batchId]);
  logSyncEvent(db, auth.shopId, auth.deviceId, 'batch_replay', batchId, null, null);
  const stored = JSON.parse(row.response_json) as PushResponse;
  return { ...stored, replayed: true, serverTime: Date.now(), serverEpoch: epoch };
}

export function handlePush(db: ServerDb, auth: { deviceId: string; shopId: string }, body: unknown): HandlerResult {
  const parsed = PushRequest.safeParse(body);
  if (!parsed.success) return { status: 400, json: apiError('BAD_REQUEST', z.prettifyError(parsed.error)) };
  const req = parsed.data;
  if (req.deviceId !== auth.deviceId) return { status: 400, json: apiError('BAD_REQUEST', 'deviceId does not match the signed-in device') };
  const epoch = getServerEpoch(db);
  const requestHash = sha256Hex(JSON.stringify(req.ops));
  const at = Date.now();
  if (Math.abs(req.sentAt - at) > SKEW_REPORT_MS) publish({ kind: 'clock_skew', shopId: auth.shopId, deviceId: auth.deviceId, skewMs: req.sentAt - at, at });

  try {
    const replay = replayStoredBatch(db, auth, req.batchId, requestHash, epoch);
    if (replay !== null && replay !== 'hash_mismatch') {
      const n = countResults(replay.results);
      publish({
        kind: 'batch',
        shopId: auth.shopId,
        deviceId: auth.deviceId,
        deviceName: deviceName(db, auth.deviceId),
        batchId: req.batchId,
        opCount: req.ops.length,
        applied: 0,
        duplicates: n.applied + n.duplicates,
        rejected: n.rejected,
        replayed: true,
        at: Date.now(),
      });
      return { status: 200, json: replay };
    }
    // Same batchId with a different body: process op by op; op-level idempotency still holds (plan 6.3 step 2).
    if (replay === 'hash_mismatch') logSyncEvent(db, auth.shopId, auth.deviceId, 'batch_hash_mismatch', req.batchId, null, null);

    const results = processOps(db, auth.shopId, auth.deviceId, req.ops, req.batchId);
    const response: PushResponse = { batchId: req.batchId, replayed: false, results, serverTime: Date.now(), serverEpoch: epoch };
    const n = countResults(results);
    db.run(
      `INSERT OR IGNORE INTO batches (shop_id, batch_id, device_id, request_hash, response_json, op_count, received_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [auth.shopId, req.batchId, auth.deviceId, requestHash, JSON.stringify(response), req.ops.length, Date.now()],
    );
    logSyncEvent(db, auth.shopId, auth.deviceId, 'batch', req.batchId, null, { ops: req.ops.length, ...n });
    publish({
      kind: 'batch',
      shopId: auth.shopId,
      deviceId: auth.deviceId,
      deviceName: deviceName(db, auth.deviceId),
      batchId: req.batchId,
      opCount: req.ops.length,
      ...n,
      replayed: false,
      at: Date.now(),
    });
    return { status: 200, json: response };
  } catch (e) {
    // plan 6.3 step 5: abort with 500; ops committed so far are safe and come back as duplicates on retry.
    dropRuntime(db, auth.shopId);
    const message = e instanceof Error ? e.message : String(e);
    console.error(`sync push failed (shop ${auth.shopId}, batch ${req.batchId}): ${message}`);
    try {
      logSyncEvent(db, auth.shopId, auth.deviceId, 'push_error', req.batchId, null, { message: message.slice(0, 200) });
    } catch {
      // the database itself may be the problem; the 500 below is what matters
    }
    return { status: 500, json: apiError('INTERNAL', 'Push failed part way. Ops saved so far are kept: send the batch again.') };
  }
}
