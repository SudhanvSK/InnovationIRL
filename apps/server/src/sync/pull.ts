// GET /v1/sync/pull?after=&limit= (plan.md 6.4): accepted ops after the cursor in server_seq order, one page at a time.
// The last page (hasMore = false) carries the state checksum at atSeq = the shop's max seq.
import { apiError, LIMITS, type PullResponse, type ServerOp } from '@khata/core';
import type { ServerDb } from '../db/db';
import { getServerEpoch } from '../db/schema';
import { publish } from '../events';
import type { HandlerResult } from './push';
import { OP_COLUMNS, rowToOp, runtimeFor, shopDevices, type OpRow } from './shopState';

const DEFAULT_LIMIT = 500;

/** A non-negative integer query value, `fallback` when absent; null when malformed. */
function intParam(value: unknown, fallback: number): number | null {
  if (value === undefined || value === '') return fallback;
  if (typeof value !== 'string' || !/^\d{1,15}$/.test(value)) return null;
  return Number(value);
}

export function handlePull(db: ServerDb, auth: { deviceId: string; shopId: string }, query: { after?: unknown; limit?: unknown }): HandlerResult {
  const after = intParam(query.after, 0);
  const limitRaw = intParam(query.limit, DEFAULT_LIMIT);
  if (after === null) return { status: 400, json: apiError('BAD_REQUEST', 'after must be a non-negative integer') };
  if (limitRaw === null || limitRaw < 1) return { status: 400, json: apiError('BAD_REQUEST', 'limit must be a positive integer') };
  const limit = Math.min(limitRaw, LIMITS.maxPullLimit);

  const rows = db.all<OpRow>(`SELECT ${OP_COLUMNS} FROM ops WHERE shop_id = ? AND server_seq > ? ORDER BY server_seq LIMIT ?`, [auth.shopId, after, limit + 1]);
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const ops: ServerOp[] = page.map((row) => ({ op: rowToOp(row), serverSeq: row.server_seq, receivedAt: row.received_at }));
  const nextAfter = page.length > 0 ? page[page.length - 1]!.server_seq : after;

  let checksum: PullResponse['checksum'] = null;
  if (!hasMore) {
    // Fold cache at the shop's max seq. If another process added ops after the SELECT, atSeq > nextAfter and the
    // phone simply skips the comparison (it compares only when its cursor equals atSeq).
    const f = runtimeFor(db, auth.shopId).fold();
    checksum = { atSeq: f.atSeq, value: f.checksum };
  }

  const response: PullResponse = {
    ops,
    nextAfter,
    hasMore,
    serverTime: Date.now(),
    serverEpoch: getServerEpoch(db),
    checksum,
    devices: shopDevices(db, auth.shopId).map((d) => ({ id: d.id, name: d.name, isSimulator: d.isSimulator })),
  };
  publish({ kind: 'pull', shopId: auth.shopId, deviceId: auth.deviceId, after, count: ops.length, at: Date.now() });
  return { status: 200, json: response };
}
