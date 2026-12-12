// Integrity check (plan.md 7.2 last paragraph): foldShop over every op in memory versus the SQL projections.
// Mismatch kinds (plan.md 8.4): 'balance' = a customer row (balance and the profile fields in the checksum),
// 'stock' = a product row, 'entry_status' = an entry row, 'conflict' = a conflict row (status, ids, detail).
import { sha256Hex } from '../lib/hash';
import type { SeqOp } from '../model/ops';
import type { PayMethod, Unit } from '../model/primitives';
import type { ConflictAction, ConflictKind, EntryKind, EntryStatus, IntegrityReport } from '../model/views';
import { compareStr } from '../fold/canonical';
import { stateCanonicalText, stateChecksum } from '../fold/checksum';
import { foldShop } from '../fold/foldShop';
import { emptyShopState, type ShopState } from '../fold/types';
import type { ReadDb } from './sqlDb';

type CustomerRow = {
  id: string;
  name: string;
  phone: string | null;
  note: string | null;
  credit_limit_paise: number | null;
  archived: number;
  merged_into_id: string | null;
  balance_paise: number;
  created_at: number;
  created_hlc: string;
  created_by_device: string;
  updated_hlc: string;
};
type ProductRow = {
  id: string;
  name: string;
  unit: Unit;
  price_paise: number;
  low_stock_milli: number;
  category: string | null;
  archived: number;
  stock_milli: number;
  sold_count: number;
  created_at: number;
  created_hlc: string;
  updated_hlc: string;
};
type EntryRow = {
  id: string;
  customer_id: string;
  kind: EntryKind;
  amount_paise: number;
  status: EntryStatus;
  replaces_id: string | null;
  root_id: string;
  method: PayMethod | null;
  note: string | null;
  reason: string | null;
  hlc: string;
  wall_time: number;
  day_key: string;
  device_id: string;
  op_id: string;
};
type ConflictRow = { id: string; kind: ConflictKind; customer_id: string | null; product_id: string | null; detected_hlc: string; detail: string };
type ResolutionRow = { conflict_id: string; op_id: string; action: ConflictAction; hlc: string; device_id: string; wall_time: number };

/** The SQL projections read back as a ShopState (entry lines and settings are not part of the comparison). */
export function readProjectionState(db: ReadDb): ShopState {
  const s = emptyShopState();
  for (const r of db.all<CustomerRow>('SELECT * FROM customers ORDER BY id')) {
    s.customers.set(r.id, {
      id: r.id,
      name: r.name,
      phone: r.phone,
      note: r.note,
      creditLimitPaise: r.credit_limit_paise,
      archived: r.archived === 1,
      mergedIntoId: r.merged_into_id,
      createdHlc: r.created_hlc,
      createdAt: r.created_at,
      createdByDevice: r.created_by_device,
      updatedHlc: r.updated_hlc,
    });
    s.balances.set(r.id, r.balance_paise);
  }
  for (const r of db.all<ProductRow>('SELECT * FROM products ORDER BY id')) {
    s.products.set(r.id, {
      id: r.id,
      name: r.name,
      unit: r.unit,
      pricePaise: r.price_paise,
      lowStockMilli: r.low_stock_milli,
      category: r.category,
      archived: r.archived === 1,
      stockMilli: r.stock_milli,
      soldCount: r.sold_count,
      createdHlc: r.created_hlc,
      createdAt: r.created_at,
      updatedHlc: r.updated_hlc,
    });
    s.stock.set(r.id, r.stock_milli);
  }
  for (const r of db.all<EntryRow>('SELECT * FROM entries ORDER BY id')) {
    s.entries.set(r.id, {
      id: r.id,
      customerId: r.customer_id,
      kind: r.kind,
      amountPaise: r.amount_paise,
      status: r.status,
      replacesId: r.replaces_id,
      rootId: r.root_id,
      method: r.method,
      note: r.note,
      reason: r.reason,
      hlc: r.hlc,
      wallTime: r.wall_time,
      dayKey: r.day_key,
      deviceId: r.device_id,
      opId: r.op_id,
      lines: [],
    });
  }
  for (const r of db.all<ConflictRow>('SELECT id, kind, customer_id, product_id, detected_hlc, detail FROM conflicts ORDER BY id')) {
    s.conflicts.set(r.id, { id: r.id, kind: r.kind, customerId: r.customer_id, productId: r.product_id, detectedHlc: r.detected_hlc, detail: JSON.parse(r.detail) as object });
  }
  for (const r of db.all<ResolutionRow>('SELECT * FROM resolutions ORDER BY conflict_id')) {
    s.resolutions.set(r.conflict_id, { conflictId: r.conflict_id, opId: r.op_id, action: r.action, hlc: r.hlc, deviceId: r.device_id, wallTime: r.wall_time });
  }
  return s;
}

/** Checksum of the SQL projections, computed exactly like stateChecksum. Equal to the fold checksum when integrity is ok. */
export function projectionChecksum(db: ReadDb): string {
  return sha256Hex(stateCanonicalText(readProjectionState(db)));
}

type Mismatch = IntegrityReport['mismatches'][number];
const MAX_MISMATCHES = 200;
const cut = (s: string) => (s.length > 300 ? `${s.slice(0, 297)}...` : s);

/** Compare two states row by row; `view` turns a row of `side` into the compared tuple. */
function diff<V>(
  kind: Mismatch['kind'],
  expected: ReadonlyMap<string, V>,
  actual: ReadonlyMap<string, V>,
  view: (id: string, v: V, side: ShopState) => unknown,
  states: { fold: ShopState; sql: ShopState },
  out: Mismatch[],
): void {
  const ids = new Set([...expected.keys(), ...actual.keys()]);
  for (const id of [...ids].sort(compareStr)) {
    const e = expected.get(id);
    const a = actual.get(id);
    const es = e === undefined ? 'missing' : JSON.stringify(view(id, e, states.fold));
    const as = a === undefined ? 'missing' : JSON.stringify(view(id, a, states.sql));
    if (es !== as && out.length < MAX_MISMATCHES) out.push({ kind, id, expected: cut(es), actual: cut(as) });
  }
}

/** Compare a fold of `ops` with the projections. Every field compared is derived by the same core functions on both sides. */
export function compareWithFold(db: ReadDb, ops: readonly SeqOp[]): { fold: ShopState; mismatches: Mismatch[] } {
  const fold = foldShop(ops);
  const sql = readProjectionState(db);
  const states = { fold, sql };
  const mismatches: Mismatch[] = [];
  diff(
    'balance',
    fold.customers,
    sql.customers,
    (id, c, st) => [st.balances.get(id) ?? 0, c.archived, c.mergedIntoId, c.name, c.phone, c.note, c.creditLimitPaise, c.createdHlc, c.createdAt, c.createdByDevice, c.updatedHlc],
    states,
    mismatches,
  );
  diff(
    'stock',
    fold.products,
    sql.products,
    (_id, p) => [p.stockMilli, p.pricePaise, p.archived, p.name, p.unit, p.lowStockMilli, p.category, p.soldCount, p.createdHlc, p.updatedHlc],
    states,
    mismatches,
  );
  diff('entry_status', fold.entries, sql.entries, (_id, e) => [e.status, e.customerId, e.kind, e.amountPaise, e.rootId, e.replacesId, e.dayKey, e.opId, e.hlc], states, mismatches);
  diff(
    'conflict',
    fold.conflicts,
    sql.conflicts,
    (id, k, st) => {
      const res = st.resolutions.get(id);
      return [res ? 'resolved' : 'open', res?.opId ?? null, k.kind, k.customerId, k.productId, k.detectedHlc, k.detail];
    },
    states,
    mismatches,
  );
  return { fold, mismatches };
}

export function checkIntegrity(db: ReadDb, ops: readonly SeqOp[], checkedAt: number): IntegrityReport {
  const started = Date.now();
  const { fold, mismatches } = compareWithFold(db, ops);
  return {
    ok: mismatches.length === 0,
    checkedAt,
    durationMs: Date.now() - started,
    opCount: ops.length,
    customersChecked: fold.customers.size,
    productsChecked: fold.products.size,
    entriesChecked: fold.entries.size,
    mismatches,
    checksum: stateChecksum(fold),
  };
}
