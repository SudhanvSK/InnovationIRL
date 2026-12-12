// Per-shop runtime (plan.md 5.2): known ID sets for validation and a fold cache for checksums and the console.
// Built lazily from the ops table and caught up with it on every call, so ops written by another process (the seed
// script) are never missed. One runtime per (db, shop): a WeakMap keyed by the db object keeps test databases apart.
import {
  addToKnown,
  emptyKnownSets,
  foldShop,
  stateChecksum,
  WALKIN_CUSTOMER_ID,
  type KnownSets,
  type Op,
  type SeqOp,
  type ShopState,
  type StateSummary,
} from '@khata/core';
import type { ServerDb } from '../db/db';

export type ShopRuntime = {
  known: KnownSets;
  maxSeq: number;
  /** Folded state at maxSeq (cached; Track B's simulate route calls rt.fold().state). Treat the state as read-only. */
  fold(): { atSeq: number; state: ShopState; checksum: string };
};

/** Internal runtime: the public ShopRuntime plus what push needs. */
export type Runtime = ShopRuntime & {
  /** Load ops committed since the last call (by this process or another one). */
  catchUp(): void;
  /** Record an op this process just committed (call after the transaction commits). */
  add(op: SeqOp & { serverSeq: number }): void;
  opCount(): number;
};

/** One row of the ops table. */
export type OpRow = {
  server_seq: number;
  op_id: string;
  device_id: string;
  hlc: string;
  wall_time: number;
  known_seq: number;
  type: string;
  payload: string;
  v: number;
  received_at: number;
};
export const OP_COLUMNS = 'server_seq, op_id, device_id, hlc, wall_time, known_seq, type, payload, v, received_at';

/** The stored op in OpSchema key order. Stored ops were validated (and trimmed by zod) before insert. */
export function rowToOp(row: OpRow): Op {
  return {
    opId: row.op_id,
    deviceId: row.device_id,
    hlc: row.hlc,
    wallTime: row.wall_time,
    knownSeq: row.known_seq,
    v: row.v,
    type: row.type,
    payload: JSON.parse(row.payload) as unknown,
  } as Op;
}

function createRuntime(db: ServerDb, shopId: string): Runtime {
  const known = emptyKnownSets();
  const ops: SeqOp[] = [];
  let cache: { atSeq: number; state: ShopState; checksum: string } | null = null;

  const rt: Runtime = {
    known,
    maxSeq: 0,
    fold() {
      if (cache?.atSeq !== rt.maxSeq) {
        const state = foldShop(ops);
        cache = { atSeq: rt.maxSeq, state, checksum: stateChecksum(state) };
      }
      return cache;
    },
    catchUp() {
      const rows = db.all<OpRow>(`SELECT ${OP_COLUMNS} FROM ops WHERE shop_id = ? AND server_seq > ? ORDER BY server_seq`, [shopId, rt.maxSeq]);
      for (const row of rows) rt.add({ ...rowToOp(row), serverSeq: row.server_seq });
    },
    add(op) {
      ops.push(op);
      addToKnown(known, op);
      rt.maxSeq = op.serverSeq; // the fold cache is keyed by maxSeq, so this invalidates it
    },
    opCount() {
      return ops.length;
    },
  };
  return rt;
}

const runtimes = new WeakMap<ServerDb, Map<string, Runtime>>();

/** The shop's runtime, caught up with the ops table. */
export function runtimeFor(db: ServerDb, shopId: string): Runtime {
  let byShop = runtimes.get(db);
  if (!byShop) {
    byShop = new Map();
    runtimes.set(db, byShop);
  }
  let rt = byShop.get(shopId);
  if (!rt) {
    rt = createRuntime(db, shopId);
    byShop.set(shopId, rt);
  }
  rt.catchUp();
  return rt;
}

/** Forget a shop's runtime (after an unexpected error); the next call rebuilds it from the ops table. */
export function dropRuntime(db: ServerDb, shopId: string): void {
  runtimes.get(db)?.delete(shopId);
}

export function getShopState(db: ServerDb, shopId: string): ShopRuntime {
  return runtimeFor(db, shopId);
}

type DeviceRow = { id: string; name: string; is_simulator: number; last_seen_at: number | null };

/** Every device of the shop, revoked ones included (their ops stay in the log and need a name). */
export function shopDevices(db: ServerDb, shopId: string): { id: string; name: string; isSimulator: boolean; lastSeenAt: number | null }[] {
  return db
    .all<DeviceRow>('SELECT id, name, is_simulator, last_seen_at FROM devices WHERE shop_id = ? ORDER BY created_at, id', [shopId])
    .map((d) => ({ id: d.id, name: d.name, isSimulator: d.is_simulator === 1, lastSeenAt: d.last_seen_at }));
}

/**
 * Counts for the console and GET /v1/state/summary. customers = records the app lists (walk-in and merged-away
 * customers excluded, archived included); entries = every entry version; openConflicts = conflicts without a resolution.
 */
export function buildStateSummary(db: ServerDb, shopId: string): StateSummary {
  const rt = runtimeFor(db, shopId);
  const { atSeq, state, checksum } = rt.fold();
  const shop = db.get<{ name: string }>('SELECT name FROM shops WHERE id = ?', [shopId]);
  const receipts = db.get<{ dup: number | null; rejected: number | null }>(
    "SELECT SUM(seen_count - 1) AS dup, SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected FROM op_receipts WHERE shop_id = ?",
    [shopId],
  );
  let customers = 0;
  for (const c of state.customers.values()) if (c.id !== WALKIN_CUSTOMER_ID && c.mergedIntoId === null) customers++;
  let openConflicts = 0;
  for (const id of state.conflicts.keys()) if (!state.resolutions.has(id)) openConflicts++;
  return {
    shopId,
    shopName: shop?.name ?? '',
    maxSeq: rt.maxSeq,
    checksum: { atSeq, value: checksum },
    counts: {
      ops: rt.opCount(),
      customers,
      products: state.products.size,
      entries: state.entries.size,
      openConflicts,
      duplicatesSeen: receipts?.dup ?? 0,
      rejected: receipts?.rejected ?? 0,
    },
    devices: shopDevices(db, shopId),
  };
}
