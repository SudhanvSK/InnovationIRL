// Sync client (plan.md 4.3, 4.4, 6.3 to 6.5). One cycle = push every pending op in batches, then pull every page,
// then compare checksums. Platform-free: the phone's SyncEngine (A5), the scenario harness (A6) and the e2e test drive
// it through a Transport (fetch in transport.ts, or anything else that speaks the plan 8.2 contract).
import { uuidv7 } from '../lib/ids';
import { PushRequest, type PullResponse, type PushResponse } from '../model/api';
import { LIMITS } from '../model/primitives';
import type { LocalEngine } from '../local/engine';

export interface Transport {
  push(req: PushRequest): Promise<PushResponse>;
  pull(after: number, limit: number): Promise<PullResponse>;
}

export type SyncEvent = { kind: 'push' | 'pull' | 'checksum' | 'error'; message: string };

/** Mutable chaos switches: the cycle sets dropNextAck back to false once it has used it. */
export type SyncChaos = { dropNextAck?: boolean };

export type SyncCycleOptions = {
  /** The device clock (Date.now() plus any simulated skew), NOT corrected by the server offset: sentAt and RTT use it. */
  now: () => number;
  onEvent?: (e: SyncEvent) => void;
  /** Checked before every request. true = stop at once, nothing is sent (Force offline, no network). */
  isOffline?: () => boolean;
  chaos?: SyncChaos;
  /** Ops per push request, default LIMITS.pushBatchSize (100). */
  batchSize?: number;
  /** Ops per pull page, default 500 (plan 6.4). */
  pageSize?: number;
};

/** Why a cycle failed. 'offline' and 'busy' send nothing; 'epoch_changed' means "Server was reset". */
export type SyncErrorKind =
  | 'offline'
  | 'busy'
  | 'timeout'
  | 'network'
  | 'unauthorized'
  | 'forbidden'
  | 'rate_limited'
  | 'bad_request'
  | 'server'
  | 'bad_response'
  | 'ack_lost'
  | 'epoch_changed'
  | 'internal';

export type SyncCycleResult = {
  ok: boolean;
  /** Ops the server answered for (applied + duplicates + rejected). */
  pushed: number;
  applied: number;
  /** New ops of other devices stored on this phone. */
  pulled: number;
  duplicates: number;
  rejected: number;
  epochChanged: boolean;
  /** null: not compared (outbox not empty, cursor behind the server checksum, or the cycle failed). */
  checksumMatch: boolean | null;
  serverChecksum: string | null;
  localChecksum: string | null;
  checksumAtSeq: number | null;
  /** Server time minus device time, from the sample with the shortest round trip in this cycle. */
  clockOffsetMs: number | null;
  newConflictIds: string[];
  error: SyncErrorKind | null;
  message: string;
};

export type ReplayMode = 'same_batch' | 'new_batch';

export type ReplayResult = {
  ok: boolean;
  replayed: boolean;
  applied: number;
  duplicates: number;
  rejected: number;
  epochChanged: boolean;
  error: SyncErrorKind | null;
  message: string;
  response: PushResponse | null;
};

/** Thrown by the dropNextAck chaos hook after the server applied a push but before results are stored. */
export class LostAckError extends Error {
  constructor() {
    super('Ack lost (simulated)');
    this.name = 'LostAckError';
  }
}

/** A request that failed: thrown by transports, turned into SyncCycleResult.error by the cycle. */
export class TransportError extends Error {
  readonly kind: SyncErrorKind;
  readonly status: number | null;
  constructor(kind: SyncErrorKind, message: string, status: number | null = null) {
    super(message);
    this.name = 'TransportError';
    this.kind = kind;
    this.status = status;
  }
}

const DEFAULT_PAGE = 500;
/** Loop guards: 1,000 batches of 100 or 10,000 pages; far above any shop, they only stop a broken server. */
const MAX_BATCHES = 1000;
const MAX_PAGES = 10_000;

/** One cycle per engine at a time (plan 6.5 single flight), even if two callers race. */
const running = new WeakSet<LocalEngine>();

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.floor(n)));

function cursorOf(engine: LocalEngine): number {
  const n = Number(engine.meta.get('sync_cursor') ?? '0');
  return Number.isSafeInteger(n) && n >= 0 ? n : 0;
}

/** The first answer of a server fixes the epoch; a different one later means the server DB was recreated. */
function epochMatches(engine: LocalEngine, epoch: string): boolean {
  const known = engine.meta.get('server_epoch');
  if (!known) {
    engine.meta.set('server_epoch', epoch);
    return true;
  }
  return known === epoch;
}

function errorOf(e: unknown): { kind: SyncErrorKind; message: string } {
  if (e instanceof LostAckError) return { kind: 'ack_lost', message: 'Ack lost (simulated): the server has these changes, they are sent again next time' };
  if (e instanceof TransportError) return { kind: e.kind, message: e.message };
  return { kind: 'internal', message: e instanceof Error ? e.message.slice(0, 200) : 'Unexpected error' };
}

function offlineError(): TransportError {
  return new TransportError('offline', 'Offline: changes stay on this phone');
}

/** Results must answer the batch op for op, in order, or nothing is marked (a broken proxy, a wrong server). */
function checkResults(req: PushRequest, res: PushResponse): void {
  const ok = res.batchId === req.batchId && res.results.length === req.ops.length && res.results.every((r, i) => r.opId === (req.ops[i] as { opId?: unknown }).opId);
  if (!ok) throw new TransportError('bad_response', 'Server answer does not match the changes sent');
}

function countResults(res: PushResponse): { applied: number; duplicates: number; rejected: number } {
  const n = { applied: 0, duplicates: 0, rejected: 0 };
  for (const r of res.results) {
    if (r.status === 'applied') n.applied++;
    else if (r.status === 'duplicate') n.duplicates++;
    else n.rejected++;
  }
  return n;
}

/** Clock offset = serverTime - (sentAt + rtt / 2) (plan 6.1); the sample with the shortest round trip wins. */
function offsetTracker(engine: LocalEngine) {
  let best: { rtt: number; offset: number } | null = null;
  return {
    sample(sentAt: number, receivedAt: number, serverTime: number): void {
      const rtt = Math.max(0, receivedAt - sentAt);
      if (best && rtt >= best.rtt) return;
      best = { rtt, offset: Math.round(serverTime - (sentAt + rtt / 2)) };
      engine.meta.set('clock_offset_ms', String(best.offset));
    },
    get offset(): number | null {
      return best?.offset ?? null;
    },
  };
}

function emptyResult(): SyncCycleResult {
  return {
    ok: false,
    pushed: 0,
    applied: 0,
    pulled: 0,
    duplicates: 0,
    rejected: 0,
    epochChanged: false,
    checksumMatch: null,
    serverChecksum: null,
    localChecksum: null,
    checksumAtSeq: null,
    clockOffsetMs: null,
    newConflictIds: [],
    error: null,
    message: '',
  };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function pushSummary(r: SyncCycleResult): string {
  const parts = [`${r.applied} saved`];
  if (r.duplicates > 0) parts.push(`${r.duplicates} already on server`);
  if (r.rejected > 0) parts.push(`${r.rejected} rejected`);
  return `Sent ${plural(r.pushed, 'change')}: ${parts.join(', ')}`;
}

function cycleMessage(r: SyncCycleResult): string {
  const head = r.pushed === 0 && r.pulled === 0 ? 'Up to date' : `Sent ${r.pushed}, received ${r.pulled}`;
  const extra = [r.duplicates > 0 ? `${r.duplicates} already on server` : '', r.rejected > 0 ? `${r.rejected} rejected` : ''].filter(Boolean).join(', ');
  const check = r.checksumMatch === true ? 'Verified' : r.checksumMatch === false ? 'Checksum mismatch: run the integrity check' : 'Not verified yet';
  return `${head}${extra ? ` (${extra})` : ''}. ${check}`;
}

/**
 * One sync cycle (plan 6.5): push all pending ops in batches (each response committed in one local transaction
 * before the next batch), pull pages until hasMore is false, then compare checksums when the outbox is empty and the
 * cursor equals the server checksum's seq. Never throws: failures come back as { ok: false, error, message }, with
 * the counts reached so far. On a server epoch change it stops and returns epochChanged without changing anything.
 */
export async function runSyncCycle(engine: LocalEngine, transport: Transport, opts: SyncCycleOptions): Promise<SyncCycleResult> {
  const r = emptyResult();
  const fail = (e: unknown): SyncCycleResult => {
    const { kind, message } = errorOf(e);
    r.error = kind;
    r.message = message;
    return r;
  };
  if (opts.isOffline?.()) return fail(offlineError());
  if (running.has(engine)) return fail(new TransportError('busy', 'A sync is already running'));
  running.add(engine);

  const clock = offsetTracker(engine);
  const emit = (kind: SyncEvent['kind'], message: string) => opts.onEvent?.({ kind, message });
  const ensureOnline = () => {
    if (opts.isOffline?.()) throw offlineError();
  };
  const fromDevices = new Map<string, number>();
  let pushLogged = false;
  let pullLogged = false;
  const logPush = () => {
    if (pushLogged || r.pushed === 0) return;
    pushLogged = true;
    engine.logEvent({ category: 'sync', action: 'sync.push', summary: pushSummary(r), after: { pushed: r.pushed, applied: r.applied, duplicates: r.duplicates, rejected: r.rejected } });
  };
  const logPull = () => {
    if (pullLogged || r.pulled === 0) return;
    pullLogged = true;
    const names = [...fromDevices.keys()];
    const from = names.length > 0 ? ` from ${names.join(', ')}` : '';
    engine.logEvent({ category: 'sync', action: 'sync.pull', summary: `Received ${plural(r.pulled, 'change')}${from}`, after: { pulled: r.pulled, cursor: cursorOf(engine) } });
  };
  const epochChanged = (): SyncCycleResult => {
    r.epochChanged = true;
    r.error = 'epoch_changed';
    r.message = 'Server was reset: this phone must be reset before it can sync again';
    emit('error', r.message);
    return r;
  };

  try {
    // Push (plan 6.3): local_seq order, at most batchSize per request, next batch only after this one is committed.
    const batchSize = clamp(opts.batchSize ?? LIMITS.pushBatchSize, 1, LIMITS.maxOpsPerPush);
    let lastFirst: string | null = null;
    for (let i = 0; i < MAX_BATCHES; i++) {
      const ops = engine.pendingOps(batchSize);
      if (ops.length === 0) break;
      if (ops[0]!.opId === lastFirst) throw new TransportError('bad_response', 'Server results did not settle the batch');
      lastFirst = ops[0]!.opId;
      ensureOnline();
      const sentAt = opts.now();
      const req: PushRequest = { batchId: uuidv7(sentAt), deviceId: engine.deviceId, sentAt, ops };
      const res = await transport.push(req);
      const receivedAt = opts.now();
      if (opts.chaos?.dropNextAck) {
        opts.chaos.dropNextAck = false;
        throw new LostAckError();
      }
      if (!epochMatches(engine, res.serverEpoch)) return epochChanged();
      checkResults(req, res);
      clock.sample(sentAt, receivedAt, res.serverTime);
      engine.db.tx(() => {
        engine.markPushResults(res.results);
        engine.meta.set('last_batch_json', JSON.stringify(req));
      });
      const n = countResults(res);
      r.pushed += res.results.length;
      r.applied += n.applied;
      r.duplicates += n.duplicates;
      r.rejected += n.rejected;
      emit('push', `Sent ${plural(res.results.length, 'change')}`);
    }
    logPush();

    // Pull (plan 6.4): each page in one local transaction together with the new cursor.
    const pageSize = clamp(opts.pageSize ?? DEFAULT_PAGE, 1, LIMITS.maxPullLimit);
    for (let i = 0; i < MAX_PAGES; i++) {
      ensureOnline();
      const after = cursorOf(engine);
      const sentAt = opts.now();
      const page = await transport.pull(after, pageSize);
      const receivedAt = opts.now();
      if (!epochMatches(engine, page.serverEpoch)) return epochChanged();
      const inRange = page.ops.every((o) => o.serverSeq > after && o.serverSeq <= page.nextAfter);
      if (page.nextAfter < after || !inRange || (page.hasMore && page.ops.length === 0)) throw new TransportError('bad_response', 'Server sent a page that does not continue the log');
      clock.sample(sentAt, receivedAt, page.serverTime);
      if (page.ops.length > 0 || page.nextAfter !== after) {
        const applied = engine.applyRemote(page.ops, { nextAfter: page.nextAfter, devices: page.devices });
        r.pulled += applied.inserted;
        r.newConflictIds.push(...applied.newConflictIds);
        const names = new Map(page.devices.map((d) => [d.id, d.name]));
        for (const so of page.ops) {
          if (so.op.deviceId === engine.deviceId) continue;
          const name = names.get(so.op.deviceId) ?? so.op.deviceId;
          fromDevices.set(name, (fromDevices.get(name) ?? 0) + 1);
        }
        if (page.ops.length > 0) emit('pull', `Received ${plural(page.ops.length, 'change')}`);
      }
      if (!page.hasMore) {
        r.serverChecksum = page.checksum?.value ?? null;
        r.checksumAtSeq = page.checksum?.atSeq ?? null;
        break;
      }
    }
    logPull();

    // Checksum (plan 6.4): only meaningful when this phone holds exactly the server's log up to atSeq.
    if (r.serverChecksum !== null && r.checksumAtSeq !== null && engine.pendingOps(1).length === 0 && cursorOf(engine) === r.checksumAtSeq) {
      r.localChecksum = engine.checksum();
      r.checksumMatch = r.localChecksum === r.serverChecksum;
      const after = { atSeq: r.checksumAtSeq, local: r.localChecksum, server: r.serverChecksum };
      if (!r.checksumMatch) {
        engine.logEvent({ category: 'sync', action: 'sync.checksum_mismatch', summary: `Checksum mismatch with the server at seq ${r.checksumAtSeq}: run the integrity check`, after });
      } else if (r.pushed > 0 || r.pulled > 0) {
        engine.logEvent({ category: 'sync', action: 'sync.verified', summary: `Checksum verified with the server at seq ${r.checksumAtSeq}`, after });
      }
      emit('checksum', r.checksumMatch ? 'Verified' : 'Checksum mismatch');
    }

    r.ok = true;
    r.clockOffsetMs = clock.offset;
    r.message = cycleMessage(r);
    return r;
  } catch (e) {
    fail(e);
    r.clockOffsetMs = clock.offset;
    try {
      logPush();
      logPull();
      if (r.error !== 'offline') engine.logEvent({ category: 'sync', action: 'sync.error', summary: `Sync failed: ${r.message}`, after: { kind: r.error, pushed: r.pushed, pulled: r.pulled } });
    } catch {
      // The history row is best effort; the result already says what failed.
    }
    emit('error', r.message);
    return r;
  } finally {
    running.delete(engine);
  }
}

/**
 * Judge tool (plan 8.7): send the last successful push request again. same_batch = same batchId, so the server
 * answers from its batch store (replayed: true); new_batch = a new batchId, so every op is checked again and comes
 * back as duplicate (or the same rejection). Either way nothing is applied twice. Results are committed like a
 * normal push (harmless: they carry the original server seqs). meta.last_batch_json is not changed.
 */
export async function replayLastBatch(
  engine: LocalEngine,
  transport: Transport,
  mode: ReplayMode,
  opts: Pick<SyncCycleOptions, 'now' | 'isOffline' | 'onEvent'>,
): Promise<ReplayResult> {
  const out: ReplayResult = { ok: false, replayed: false, applied: 0, duplicates: 0, rejected: 0, epochChanged: false, error: null, message: '', response: null };
  const fail = (e: unknown): ReplayResult => {
    const { kind, message } = errorOf(e);
    out.error = kind;
    out.message = message;
    return out;
  };
  if (opts.isOffline?.()) return fail(offlineError());
  let stored: PushRequest | null = null;
  try {
    const parsed = PushRequest.safeParse(JSON.parse(engine.meta.get('last_batch_json') ?? 'null'));
    stored = parsed.success && parsed.data.deviceId === engine.deviceId ? parsed.data : null;
  } catch {
    stored = null;
  }
  if (!stored) return fail(new TransportError('bad_request', 'Nothing to replay yet: sync once first'));
  if (running.has(engine)) return fail(new TransportError('busy', 'A sync is already running'));
  running.add(engine);
  try {
    const sentAt = opts.now();
    const req: PushRequest = { ...stored, batchId: mode === 'same_batch' ? stored.batchId : uuidv7(sentAt), sentAt };
    const res = await transport.push(req);
    if (!epochMatches(engine, res.serverEpoch)) {
      out.epochChanged = true;
      return fail(new TransportError('epoch_changed', 'Server was reset: this phone must be reset before it can sync again'));
    }
    checkResults(req, res);
    engine.markPushResults(res.results);
    const n = countResults(res);
    Object.assign(out, n, { ok: true, replayed: res.replayed, response: res });
    out.message = res.replayed
      ? `Server recognised batch ${req.batchId.slice(-6)} and returned its stored answer: nothing applied twice`
      : `Re-sent ${plural(req.ops.length, 'change')} as a new batch: ${n.applied} new, ${n.duplicates} already on server, ${n.rejected} rejected`;
    engine.logEvent({ category: 'sync', action: 'sync.replay', summary: `Replayed last batch (${mode === 'same_batch' ? 'same batch id' : 'new batch id'}): ${out.message}`, after: { mode, replayed: res.replayed, ...n } });
    opts.onEvent?.({ kind: 'push', message: out.message });
    return out;
  } catch (e) {
    fail(e);
    opts.onEvent?.({ kind: 'error', message: out.message });
    return out;
  } finally {
    running.delete(engine);
  }
}
