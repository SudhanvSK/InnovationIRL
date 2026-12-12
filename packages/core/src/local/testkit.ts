// Test support for engine tests (not part of the public API): an in-memory sequencing server with the real validator
// (plan.md 6.3 receipts and per-op validation) and push/pull helpers that drive LocalEngine the way A4's sync client will.
import type { OpResult, ServerOp } from '../model/api';
import type { Op, SeqOp } from '../model/ops';
import { addToKnown, emptyKnownSets, validateRawOpForServer } from '../validate/validateOp';
import type { LocalEngine } from './engine';

export class MemoryServer {
  readonly log: ServerOp[] = [];
  readonly receipts = new Map<string, OpResult>();
  readonly known = emptyKnownSets();
  /** Test hook: reject an otherwise valid op (a rule the phone does not know), with NOT_ALLOWED. */
  rejectIf: ((op: Op) => boolean) | null = null;

  constructor(private readonly clock: () => number = () => 0) {}

  get maxSeq(): number {
    return this.log.length;
  }

  push(authDeviceId: string, ops: readonly unknown[]): OpResult[] {
    return ops.map((raw) => {
      const id = (raw as { opId?: unknown } | null)?.opId;
      const opId = typeof id === 'string' ? id : '';
      const prior = this.receipts.get(opId);
      if (prior) return prior.status === 'rejected' ? prior : { ...prior, status: 'duplicate' as const };
      const v = validateRawOpForServer(raw, this.known, { authDeviceId, maxSeq: this.maxSeq });
      let res: OpResult;
      if (!v.ok) {
        res = { opId, status: 'rejected', serverSeq: null, error: { code: v.code, message: v.message } };
      } else if (this.rejectIf?.(v.op)) {
        res = { opId, status: 'rejected', serverSeq: null, error: { code: 'NOT_ALLOWED', message: 'rejected by a test rule' } };
      } else {
        const serverSeq = this.log.length + 1;
        this.log.push({ op: v.op, serverSeq, receivedAt: this.clock() });
        addToKnown(this.known, v.op);
        res = { opId, status: 'applied', serverSeq, error: null };
      }
      if (opId) this.receipts.set(opId, res);
      return res;
    });
  }

  pull(after: number, limit: number): { ops: ServerOp[]; nextAfter: number; hasMore: boolean } {
    const ops = this.log.slice(after, after + limit);
    const last = ops[ops.length - 1];
    return { ops, nextAfter: last ? last.serverSeq : after, hasMore: after + ops.length < this.log.length };
  }

  seqOps(): SeqOp[] {
    return this.log.map((s) => ({ ...s.op, serverSeq: s.serverSeq }) as SeqOp);
  }
}

/** Push pending ops in batches and commit each response. With dropAck: one batch is applied by the server, the ack is lost. */
export function pushAll(engine: LocalEngine, server: MemoryServer, opts: { batch?: number; dropAck?: boolean } = {}): OpResult[] {
  const out: OpResult[] = [];
  for (let guard = 0; guard < 1000; guard++) {
    const pending = engine.pendingOps(opts.batch ?? 100);
    if (pending.length === 0) break;
    const results = server.push(engine.deviceId, pending);
    out.push(...results);
    if (opts.dropAck) break;
    engine.markPushResults(results);
  }
  return out;
}

/** Pull pages until the server has nothing more after this engine's cursor. Returns the number of ops received. */
export function pullAll(engine: LocalEngine, server: MemoryServer, pageSize = 500): number {
  let n = 0;
  for (let guard = 0; guard < 100_000; guard++) {
    const after = Number(engine.meta.get('sync_cursor') ?? '0');
    const page = server.pull(after, pageSize);
    if (page.ops.length > 0) engine.applyRemote(page.ops, { nextAfter: page.nextAfter });
    n += page.ops.length;
    if (!page.hasMore) break;
  }
  return n;
}

export function syncOnce(engine: LocalEngine, server: MemoryServer, pageSize = 500): void {
  pushAll(engine, server);
  pullAll(engine, server, pageSize);
}

/** Sync every engine in order, twice (everyone then has everything). */
export function syncEveryone(engines: readonly LocalEngine[], server: MemoryServer): void {
  for (let round = 0; round < 2; round++) for (const e of engines) syncOnce(e, server);
}
