// Projector (plan.md 7.2 last paragraph, track-A A3): keeps the SQL projections equal to foldShop over the device's
// op set, refolding only what a batch of ops touches, with the same per-aggregate functions foldShop uses:
// 1. customer profiles of the affected customers (foldCustomerProfile),
// 2. merges for the whole shop (foldMerges: cheap, merge ops are few) and merged_into_id where it changed,
// 3. ledgers of the affected customers (foldCustomerLedger), written as a diff (insert new entries, update statuses),
// 4. money columns and archived_with_balance for every customer of a touched merge group,
// 5. duplicate customers (global) when a create or a merge is in the batch,
// 6. products whose ops or active sale lines changed (foldProduct), settings, resolutions.
// The caller runs project() inside the transaction that wrote the ops. Every SQL string is a constant.
import { parseHlc } from '../lib/hlc';
import { normalizeName } from '../lib/text';
import { dayKeyIST } from '../lib/time';
import type { Op, SeqOp } from '../model/ops';
import { WALKIN_CUSTOMER_ID } from '../model/primitives';
import { canonicalOps } from '../fold/canonical';
import { foldCustomerProfile, SYSTEM_DEVICE_ID, WALKIN_NAME, ZERO_HLC } from '../fold/customers';
import type { FieldWriter } from '../fold/canonical';
import { foldCustomerLedger, isLedgerOp, type LedgerResult } from '../fold/ledger';
import { detectArchivedWithBalance, detectDuplicateCustomers, foldMerges } from '../fold/merges';
import { foldProduct, type SaleLineRef } from '../fold/products';
import { foldResolutions } from '../fold/resolutions';
import { foldSettings } from '../fold/settings';
import { conflictId, makeConflict, type OversellDetail } from '../fold/conflicts';
import type { Unit } from '../model/primitives';
import type { ConflictRecord, CustomerState, EntryState } from '../fold/types';
import { loadOpsOfCustomer, loadOpsOfProduct, loadOpsOfType, loadProfileOps, SQL_OPS } from './opsStore';
import { PROJECTION_TABLES } from './schema';
import type { SqlDb } from './sqlDb';

export type Scope = {
  customers: Set<string>;
  products: Set<string>;
  /** A customer.create is in the batch: duplicate customers are recomputed. */
  creates: boolean;
  merges: boolean;
  settings: boolean;
  resolutions: boolean;
};

export type ProjectResult = { newConflictIds: string[] };

export function emptyScope(): Scope {
  return { customers: new Set(), products: new Set(), creates: false, merges: false, settings: false, resolutions: false };
}

/** What one op can change. Used for new ops, ops whose serverSeq arrived (concurrency changes) and rejected ops. */
export function addToScope(s: Scope, op: Op): void {
  switch (op.type) {
    case 'customer.create':
      s.customers.add(op.payload.customerId);
      s.creates = true;
      break;
    case 'customer.update':
      s.customers.add(op.payload.customerId);
      break;
    case 'customer.merge':
      s.customers.add(op.payload.sourceId);
      s.customers.add(op.payload.targetId);
      s.merges = true;
      break;
    case 'sale.create':
      s.customers.add(op.payload.customerId);
      for (const l of op.payload.lines) s.products.add(l.productId);
      break;
    case 'payment.create':
    case 'balance.adjust':
    case 'entry.void':
      s.customers.add(op.payload.customerId);
      break;
    case 'entry.correct':
      s.customers.add(op.payload.customerId);
      if (op.payload.replacement.kind === 'sale') for (const l of op.payload.replacement.lines) s.products.add(l.productId);
      break;
    case 'product.create':
    case 'product.update':
    case 'stock.adjust':
      s.products.add(op.payload.productId);
      break;
    case 'conflict.resolve':
      s.resolutions = true;
      break;
    case 'settings.update':
      s.settings = true;
      break;
  }
}

/** Every aggregate of the shop (rebuild). */
export function fullScope(db: SqlDb): Scope {
  const s = emptyScope();
  for (const r of db.all<{ id: string }>(SQL_OPS.distinctCustomers)) s.customers.add(r.id);
  for (const r of db.all<{ id: string }>(SQL_OPS.distinctProducts)) s.products.add(r.id);
  s.customers.add(WALKIN_CUSTOMER_ID);
  s.creates = true;
  s.merges = true;
  s.settings = true;
  s.resolutions = true;
  return s;
}

const LEDGER_CONFLICT_KINDS = "('stale_adjustment', 'void_vs_correct', 'competing_correction', 'duplicate_payment')";

export const SQL_P = {
  walkin: `INSERT OR IGNORE INTO customers (id, name, name_norm, phone, note, credit_limit_paise, archived, merged_into_id, balance_paise,
    total_credit_paise, total_paid_paise, last_activity_at, created_at, created_hlc, created_by_device, updated_hlc)
    VALUES (?, ?, ?, NULL, NULL, NULL, 0, NULL, 0, 0, 0, NULL, 0, ?, ?, ?)`,
  customerRows: 'SELECT id, merged_into_id, archived FROM customers',
  customerRow: 'SELECT id, merged_into_id FROM customers WHERE id = ?',
  groupMembers: 'SELECT id FROM customers WHERE id = ? OR merged_into_id = ?',
  entryExists: 'SELECT 1 AS x FROM entries WHERE id = ?',
  productStock: 'SELECT stock_milli, unit FROM products WHERE id = ?',
  addSold: 'UPDATE products SET stock_milli = ?, sold_count = sold_count + ? WHERE id = ?',
  conflictsOfCustomerKind: 'SELECT id, detail FROM conflicts WHERE customer_id = ? AND kind = ?',
  conflictsOfProductKind: 'SELECT id, detail FROM conflicts WHERE product_id = ? AND kind = ?',
  setConflictDetail: 'UPDATE conflicts SET detail = ? WHERE id = ?',
  customersCreated: 'SELECT id, created_hlc FROM customers WHERE id != ?',
  upsertCustomer: `INSERT INTO customers (id, name, name_norm, phone, note, credit_limit_paise, archived, merged_into_id, balance_paise,
    total_credit_paise, total_paid_paise, last_activity_at, created_at, created_hlc, created_by_device, updated_hlc)
    VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 0, 0, 0, NULL, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET name = excluded.name, name_norm = excluded.name_norm, phone = excluded.phone, note = excluded.note,
      credit_limit_paise = excluded.credit_limit_paise, archived = excluded.archived, created_at = excluded.created_at,
      created_hlc = excluded.created_hlc, created_by_device = excluded.created_by_device, updated_hlc = excluded.updated_hlc`,
  deleteCustomer: 'DELETE FROM customers WHERE id = ?',
  setMerged: 'UPDATE customers SET merged_into_id = ? WHERE id = ?',
  ownMoney: `SELECT COALESCE(SUM(CASE WHEN status = 'active' THEN amount_paise ELSE 0 END), 0) AS bal,
    COALESCE(SUM(CASE WHEN status = 'active' AND amount_paise > 0 THEN amount_paise ELSE 0 END), 0) AS credit,
    COALESCE(SUM(CASE WHEN status = 'active' AND amount_paise < 0 THEN -amount_paise ELSE 0 END), 0) AS paid,
    MAX(wall_time) AS last FROM entries WHERE customer_id = ?`,
  setMoney: 'UPDATE customers SET balance_paise = ?, total_credit_paise = ?, total_paid_paise = ?, last_activity_at = ? WHERE id = ?',
  entryStatuses: 'SELECT id, status, op_id FROM entries WHERE customer_id = ?',
  activeLinesOfCustomer: `SELECT l.entry_id, l.line_no, l.product_id, l.qty_milli FROM entry_lines l JOIN entries e ON e.id = l.entry_id
    WHERE e.customer_id = ? AND e.status = 'active' AND e.kind = 'sale'`,
  insertEntry: `INSERT OR REPLACE INTO entries (id, customer_id, kind, amount_paise, status, replaces_id, root_id, method, note, reason, hlc, wall_time,
    day_key, device_id, op_id, item_count) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  insertLine: `INSERT OR REPLACE INTO entry_lines (entry_id, line_no, product_id, name, unit, qty_milli, unit_price_paise, line_total_paise)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  setEntryStatus: 'UPDATE entries SET status = ? WHERE id = ?',
  deleteEntry: 'DELETE FROM entries WHERE id = ?',
  deleteLines: 'DELETE FROM entry_lines WHERE entry_id = ?',
  conflictIds: 'SELECT id FROM conflicts',
  insertConflict: 'INSERT OR REPLACE INTO conflicts (id, kind, customer_id, product_id, detected_hlc, detected_at, detail) VALUES (?, ?, ?, ?, ?, ?, ?)',
  deleteFieldConflictsOfCustomer: "DELETE FROM conflicts WHERE kind = 'field' AND customer_id = ?",
  deleteLedgerConflicts: `DELETE FROM conflicts WHERE customer_id = ? AND kind IN ${LEDGER_CONFLICT_KINDS}`,
  deleteArchivedConflicts: "DELETE FROM conflicts WHERE kind = 'archived_with_balance' AND customer_id = ?",
  deleteDuplicateCustomerConflicts: "DELETE FROM conflicts WHERE kind = 'duplicate_customer'",
  deleteProductConflicts: 'DELETE FROM conflicts WHERE product_id = ?',
  deleteSettingsConflicts: "DELETE FROM conflicts WHERE kind = 'field' AND customer_id IS NULL AND product_id IS NULL",
  activeLinesOfProduct: `SELECT e.id AS entry_id, e.op_id, e.hlc, e.device_id, e.wall_time, l.line_no, l.qty_milli FROM entry_lines l
    JOIN entries e ON e.id = l.entry_id WHERE l.product_id = ? AND e.status = 'active' AND e.kind = 'sale'`,
  upsertProduct: `INSERT OR REPLACE INTO products (id, name, name_norm, unit, price_paise, low_stock_milli, category, archived, stock_milli, sold_count,
    created_at, created_hlc, updated_hlc) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  deleteProduct: 'DELETE FROM products WHERE id = ?',
  deleteMoves: 'DELETE FROM stock_moves WHERE product_id = ?',
  insertMove: `INSERT OR REPLACE INTO stock_moves (id, product_id, kind, delta_milli, expected_milli, note, hlc, wall_time, day_key, device_id, op_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  deleteSettings: 'DELETE FROM settings',
  insertSetting: 'INSERT OR REPLACE INTO settings (key, value, hlc) VALUES (?, ?, ?)',
  deleteResolutions: 'DELETE FROM resolutions',
  insertResolution: 'INSERT OR REPLACE INTO resolutions (conflict_id, op_id, action, hlc, device_id, wall_time) VALUES (?, ?, ?, ?, ?, ?)',
} as const;

const PROFILE_TYPES: ReadonlySet<string> = new Set(['customer.create', 'customer.update']);

/** Wall time of an HLC (ms), 0 if it does not parse. */
export function hlcTime(hlc: string): number {
  try {
    return parseHlc(hlc).pt;
  } catch {
    return 0;
  }
}

/** The built-in walk-in row (plan.md D7: it is part of every replica's state and of the checksum). */
export function ensureWalkin(db: SqlDb): void {
  db.run(SQL_P.walkin, [WALKIN_CUSTOMER_ID, WALKIN_NAME, normalizeName(WALKIN_NAME), ZERO_HLC, SYSTEM_DEVICE_ID, ZERO_HLC]);
}

export function truncateProjections(db: SqlDb): void {
  for (const t of PROJECTION_TABLES) db.exec(`DELETE FROM ${t}`);
}

function insertConflict(db: SqlDb, k: ConflictRecord): void {
  db.run(SQL_P.insertConflict, [k.id, k.kind, k.customerId, k.productId, k.detectedHlc, hlcTime(k.detectedHlc), JSON.stringify(k.detail)]);
}

type Profile = { state: CustomerState; archivedBy: FieldWriter | null };
type Money = { bal: number; credit: number; paid: number; last: number | null };

/** Project a batch of ops (already in the ops table, or just marked acked or rejected). Run inside a transaction. */
export function project(db: SqlDb, ops: readonly Op[]): ProjectResult {
  const s = emptyScope();
  for (const op of ops) addToScope(s, op);
  return refold(db, s);
}

/** Truncate every projection and refold the whole shop. Run inside a transaction. */
export function rebuildProjections(db: SqlDb): void {
  truncateProjections(db);
  refold(db, fullScope(db));
}

export function refold(db: SqlDb, scope: Scope): ProjectResult {
  const before = new Set(db.all<{ id: string }>(SQL_P.conflictIds).map((r) => r.id));
  ensureWalkin(db);
  const rowsBefore = new Map(db.all<{ id: string; merged_into_id: string | null; archived: number }>(SQL_P.customerRows).map((r) => [r.id, r]));

  const opsCache = new Map<string, SeqOp[]>();
  const opsOf = (id: string): SeqOp[] => {
    let ops = opsCache.get(id);
    if (!ops) {
      ops = loadOpsOfCustomer(db, id);
      opsCache.set(id, ops);
    }
    return ops;
  };
  const profileCache = new Map<string, Profile | null>();
  const profileOf = (id: string): Profile | null => {
    if (profileCache.has(id)) return profileCache.get(id) ?? null;
    const cached = opsCache.get(id);
    const prof = foldCustomerProfile(cached ? cached.filter((o) => PROFILE_TYPES.has(o.type)) : loadProfileOps(db, id));
    const state = prof.customers.get(id);
    const p = state ? { state, archivedBy: prof.archivedBy.get(id) ?? null } : null;
    profileCache.set(id, p);
    return p;
  };

  // 1. Profiles of the affected customers (walk-in is virtual and never changes).
  for (const id of scope.customers) {
    if (id === WALKIN_CUSTOMER_ID) continue;
    refoldProfile(db, id, opsOf(id), profileCache);
  }

  // 2. Merges over every existing customer; merged_into_id where it changed.
  const created = db.all<{ id: string; created_hlc: string }>(SQL_P.customersCreated, [WALKIN_CUSTOMER_ID]);
  const exists = new Set(created.map((c) => c.id));
  exists.add(WALKIN_CUSTOMER_ID);
  const merge = foldMerges(
    created.map((c) => ({ id: c.id, createdHlc: c.created_hlc })),
    loadOpsOfType(db, 'customer.merge'),
  );
  const repOf = (id: string): string => merge.repOf.get(id) ?? id;
  const membersOf = (rep: string): readonly string[] => merge.groups.get(rep) ?? [rep];
  const changedMerged: string[] = [];
  for (const c of created) {
    const want = repOf(c.id) === c.id ? null : repOf(c.id);
    const had = rowsBefore.get(c.id)?.merged_into_id ?? null;
    if (want !== had) {
      db.run(SQL_P.setMerged, [want, c.id]);
      changedMerged.push(c.id);
    }
  }

  // Customers whose money columns or archived alert can change: the affected ones and every member of their groups,
  // before and after this batch.
  const seeds = new Set<string>([...scope.customers, ...changedMerged]);
  const reps = new Set<string>();
  for (const id of seeds) {
    reps.add(repOf(id));
    const old = rowsBefore.get(id)?.merged_into_id;
    if (old) reps.add(old);
  }
  const touched = new Set<string>(seeds);
  for (const rep of reps) for (const m of membersOf(rep)) touched.add(m);

  // 3. Ledgers of the affected customers; collect products whose active sale lines changed.
  const products = new Set(scope.products);
  for (const id of scope.customers) {
    const ledgerOps = exists.has(id) ? opsOf(id).filter(isLedgerOp) : null;
    refoldLedger(db, id, ledgerOps, products);
  }

  // 4. Money columns (merge representatives hold the group sum) and archived_with_balance.
  refreshMoney(db, touched, { repOf, membersOf, exists: (id) => exists.has(id) }, profileOf);

  // 5. Duplicate customers (global: creates are few).
  if (scope.creates || scope.merges || changedMerged.length > 0) {
    db.run(SQL_P.deleteDuplicateCustomerConflicts);
    const creates = foldCustomerProfile(loadOpsOfType(db, 'customer.create')).creates;
    for (const k of detectDuplicateCustomers(creates, merge.repOf)) insertConflict(db, k);
  }

  // 6. Products, settings, resolutions.
  for (const id of products) refoldProduct(db, id);
  if (scope.settings) refoldSettings(db);
  if (scope.resolutions) refoldResolutions(db);

  const newConflictIds = db
    .all<{ id: string }>(SQL_P.conflictIds)
    .map((r) => r.id)
    .filter((id) => !before.has(id))
    .sort();
  return { newConflictIds };
}

type GroupView = { repOf(id: string): string; membersOf(rep: string): readonly string[]; exists(id: string): boolean };

/** Money columns (a merge representative holds its group's sum) and the archived_with_balance alert of these customers. */
function refreshMoney(db: SqlDb, touched: Iterable<string>, g: GroupView, profileOf: (id: string) => Profile | null): void {
  const own = new Map<string, Money>();
  const ownMoney = (id: string): Money => {
    let m = own.get(id);
    if (!m) {
      m = db.get<Money>(SQL_P.ownMoney, [id]) ?? { bal: 0, credit: 0, paid: 0, last: null };
      own.set(id, m);
    }
    return m;
  };
  const groupMoney = (id: string): Money => {
    const members = g.membersOf(g.repOf(id));
    if (members.length <= 1) return ownMoney(id);
    const sum: Money = { bal: 0, credit: 0, paid: 0, last: null };
    for (const m of members) {
      const x = ownMoney(m);
      sum.bal += x.bal;
      sum.credit += x.credit;
      sum.paid += x.paid;
      if (x.last !== null && (sum.last === null || x.last > sum.last)) sum.last = x.last;
    }
    return sum;
  };
  for (const id of touched) {
    if (!g.exists(id)) {
      db.run(SQL_P.deleteArchivedConflicts, [id]);
      continue;
    }
    const m = g.repOf(id) === id ? groupMoney(id) : ownMoney(id);
    db.run(SQL_P.setMoney, [m.bal, m.credit, m.paid, m.last, id]);
    if (id === WALKIN_CUSTOMER_ID) continue;
    db.run(SQL_P.deleteArchivedConflicts, [id]);
    const p = profileOf(id);
    if (!p || !p.state.archived || !p.archivedBy) continue;
    const archivedBy = new Map([[id, p.archivedBy]]);
    for (const k of detectArchivedWithBalance([p.state], archivedBy, (cid) => groupMoney(cid).bal)) insertConflict(db, k);
  }
}

/** Rewrite one number in the stored detail of some conflicts (the fold writes it from the current state). */
function setDetailNumber(db: SqlDb, rows: readonly { id: string; detail: string }[], key: string, value: number): void {
  for (const r of rows) {
    const d = JSON.parse(r.detail) as Record<string, unknown>;
    if (d[key] === value) continue;
    d[key] = value;
    db.run(SQL_P.setConflictDetail, [JSON.stringify(d), r.id]);
  }
}

const APPEND_TYPES: ReadonlySet<string> = new Set(['sale.create', 'payment.create']);

/**
 * Fast path for a local command that only adds sales and payments (a tap on Save), so a write costs the same with
 * 50 or 50,000 ops on the phone. It is exact, not an estimate:
 * - the ops sort after every op on this phone (the clock has moved past every HLC it holds; checked per customer and
 *   product with the HLC indexes), and they are concurrent with no op here (their knownSeq is the pull cursor; checked);
 * - so existing entries keep their status, no ledger conflict appears or goes, and a product's stock events replay
 *   unchanged up to the new lines.
 * What changes: the new entry rows, money columns of the customer's group, archived_with_balance alerts, new oversell
 * crossings, sold counts and stock, and the "now" numbers inside existing stale_adjustment and oversell details.
 * Returns null, having written nothing, when a check fails: the caller then runs project().
 */
export function projectLocalAppend(db: SqlDb, ops: readonly Op[]): ProjectResult | null {
  if (ops.length === 0 || ops.some((o) => !APPEND_TYPES.has(o.type))) return null;
  const sorted = canonicalOps(ops.map((o) => ({ ...o, serverSeq: null }) as SeqOp));
  const deviceId = sorted[0]!.deviceId;
  if (sorted.some((o) => o.deviceId !== deviceId)) return null;

  const byCustomer = new Map<string, SeqOp[]>();
  const lines = new Map<string, { op: SeqOp; entryId: string; lineNo: number; qtyMilli: number }[]>();
  for (const op of sorted) {
    if (op.type !== 'sale.create' && op.type !== 'payment.create') return null;
    const list = byCustomer.get(op.payload.customerId);
    if (list) list.push(op);
    else byCustomer.set(op.payload.customerId, [op]);
    if (op.type !== 'sale.create') continue;
    const entryId = op.payload.entryId;
    op.payload.lines.forEach((l, lineNo) => {
      const ls = lines.get(l.productId);
      const ref = { op, entryId, lineNo, qtyMilli: l.qtyMilli };
      if (ls) ls.push(ref);
      else lines.set(l.productId, [ref]);
    });
  }

  // Checks (no writes yet).
  const newEntries: EntryState[] = [];
  const reps = new Map<string, string>();
  for (const [cid, list] of byCustomer) {
    const row = db.get<{ id: string; merged_into_id: string | null }>(SQL_P.customerRow, [cid]);
    if (!row) return null;
    reps.set(cid, row.merged_into_id ?? cid);
    if ((db.get<{ n: number }>(SQL_OPS.customerFrom, [cid, list[0]!.hlc])?.n ?? -1) !== list.length) return null;
    const knownSeq = Math.min(...list.map((o) => o.knownSeq));
    if (db.get(SQL_OPS.unseenByCustomer, [cid, deviceId, knownSeq])) return null;
    const r = foldCustomerLedger(list);
    if (r.conflicts.length > 0) return null;
    for (const e of r.entries) {
      if (e.status !== 'active' || db.get(SQL_P.entryExists, [e.id])) return null;
      newEntries.push(e);
    }
  }
  const stock = new Map<string, { stock_milli: number; unit: string }>();
  for (const [pid, ls] of lines) {
    const row = db.get<{ stock_milli: number; unit: string }>(SQL_P.productStock, [pid]);
    if (!row) return null;
    if ((db.get<{ n: number }>(SQL_OPS.productFrom, [pid, ls[0]!.op.hlc])?.n ?? -1) !== 0) return null;
    stock.set(pid, row);
  }

  // Writes.
  const before = new Set(db.all<{ id: string }>(SQL_P.conflictIds).map((r) => r.id));
  for (const e of newEntries) insertEntry(db, e);

  for (const [pid, ls] of lines) {
    const p = stock.get(pid)!;
    let now = p.stock_milli;
    const crossings: { id: string; hlc: string; detail: OversellDetail }[] = [];
    for (const l of ls) {
      const was = now;
      now -= l.qtyMilli;
      if (was >= 0 && now < 0) {
        const sale = { opId: l.op.opId, deviceId: l.op.deviceId, hlc: l.op.hlc, wallTime: l.op.wallTime };
        const detail: OversellDetail = {
          productId: pid,
          entryId: l.entryId,
          unit: p.unit as Unit,
          sale,
          qtyMilli: l.qtyMilli,
          stockBeforeMilli: was,
          stockAfterMilli: now,
          stockNowMilli: 0,
        };
        crossings.push({ id: conflictId.oversell(pid, l.entryId), hlc: l.op.hlc, detail });
      }
    }
    db.run(SQL_P.addSold, [now, ls.length, pid]);
    setDetailNumber(db, db.all<{ id: string; detail: string }>(SQL_P.conflictsOfProductKind, [pid, 'oversell']), 'stockNowMilli', now);
    for (const c of crossings) {
      c.detail.stockNowMilli = now;
      if (!before.has(c.id)) insertConflict(db, makeConflict(c.id, 'oversell', { productId: pid }, c.hlc, c.detail));
    }
  }

  const memberCache = new Map<string, string[]>();
  const membersOf = (rep: string): string[] => {
    let m = memberCache.get(rep);
    if (!m) {
      m = db.all<{ id: string }>(SQL_P.groupMembers, [rep, rep]).map((r) => r.id);
      memberCache.set(rep, m);
    }
    return m;
  };
  const repOf = (id: string): string => reps.get(id) ?? db.get<{ merged_into_id: string | null }>(SQL_P.customerRow, [id])?.merged_into_id ?? id;
  const touched = new Set<string>();
  for (const [cid, rep] of reps) {
    touched.add(cid);
    for (const m of membersOf(rep)) touched.add(m);
  }
  const profileOf = (id: string): Profile | null => {
    const prof = foldCustomerProfile(loadProfileOps(db, id));
    const state = prof.customers.get(id);
    return state ? { state, archivedBy: prof.archivedBy.get(id) ?? null } : null;
  };
  refreshMoney(db, touched, { repOf, membersOf, exists: (id) => id === WALKIN_CUSTOMER_ID || !!db.get(SQL_P.customerRow, [id]) }, profileOf);

  for (const cid of byCustomer.keys()) {
    const stale = db.all<{ id: string; detail: string }>(SQL_P.conflictsOfCustomerKind, [cid, 'stale_adjustment']);
    if (stale.length === 0) continue;
    const bal = db.get<Money>(SQL_P.ownMoney, [cid])?.bal ?? 0;
    setDetailNumber(db, stale, 'balanceNowPaise', bal);
  }

  const newConflictIds = db
    .all<{ id: string }>(SQL_P.conflictIds)
    .map((r) => r.id)
    .filter((id) => !before.has(id))
    .sort();
  return { newConflictIds };
}

function refoldProfile(db: SqlDb, id: string, ops: readonly SeqOp[], cache: Map<string, Profile | null>): void {
  const prof = foldCustomerProfile(ops.filter((o) => PROFILE_TYPES.has(o.type)));
  db.run(SQL_P.deleteFieldConflictsOfCustomer, [id]);
  const c = prof.customers.get(id);
  if (!c) {
    db.run(SQL_P.deleteCustomer, [id]);
    cache.set(id, null);
    return;
  }
  db.run(SQL_P.upsertCustomer, [
    c.id,
    c.name,
    normalizeName(c.name),
    c.phone,
    c.note,
    c.creditLimitPaise,
    c.archived ? 1 : 0,
    c.createdAt,
    c.createdHlc,
    c.createdByDevice,
    c.updatedHlc,
  ]);
  for (const k of prof.conflicts) insertConflict(db, k);
  cache.set(id, { state: c, archivedBy: prof.archivedBy.get(id) ?? null });
}

const lineKey = (entryId: string, lineNo: number, productId: string, qtyMilli: number) => `${entryId}|${lineNo}|${productId}|${qtyMilli}`;

function insertEntry(db: SqlDb, e: EntryState): void {
  db.run(SQL_P.insertEntry, [
    e.id,
    e.customerId,
    e.kind,
    e.amountPaise,
    e.status,
    e.replacesId,
    e.rootId,
    e.method,
    e.note,
    e.reason,
    e.hlc,
    e.wallTime,
    e.dayKey,
    e.deviceId,
    e.opId,
    e.lines.length,
  ]);
  e.lines.forEach((l, i) => db.run(SQL_P.insertLine, [e.id, i, l.productId, l.name, l.unit, l.qtyMilli, l.unitPricePaise, l.lineTotalPaise]));
}

/**
 * Rewrite one customer's ledger as a diff: new entries are inserted, changed statuses updated, vanished entries deleted
 * (entry content never changes for a given id and op). Products whose active sale lines changed are added to `products`.
 * `ledgerOps` null = the customer does not exist (no create, or its create was rejected): every entry goes.
 */
function refoldLedger(db: SqlDb, id: string, ledgerOps: readonly SeqOp[] | null, products: Set<string>): void {
  const beforeLines = new Map<string, string>();
  for (const r of db.all<{ entry_id: string; line_no: number; product_id: string; qty_milli: number }>(SQL_P.activeLinesOfCustomer, [id])) {
    beforeLines.set(lineKey(r.entry_id, r.line_no, r.product_id, r.qty_milli), r.product_id);
  }
  const existing = new Map(db.all<{ id: string; status: string; op_id: string }>(SQL_P.entryStatuses, [id]).map((r) => [r.id, r]));
  const result: LedgerResult = ledgerOps ? foldCustomerLedger(ledgerOps) : { entries: [], balancePaise: 0, conflicts: [] };

  const afterLines = new Map<string, string>();
  const seen = new Set<string>();
  for (const e of result.entries) {
    seen.add(e.id);
    const old = existing.get(e.id);
    if (!old || old.op_id !== e.opId) {
      if (old) db.run(SQL_P.deleteLines, [e.id]);
      insertEntry(db, e);
    } else if (old.status !== e.status) {
      db.run(SQL_P.setEntryStatus, [e.status, e.id]);
    }
    if (e.kind === 'sale' && e.status === 'active') e.lines.forEach((l, i) => afterLines.set(lineKey(e.id, i, l.productId, l.qtyMilli), l.productId));
  }
  for (const entryId of existing.keys()) {
    if (seen.has(entryId)) continue;
    db.run(SQL_P.deleteEntry, [entryId]);
    db.run(SQL_P.deleteLines, [entryId]);
  }
  for (const [k, p] of beforeLines) if (!afterLines.has(k)) products.add(p);
  for (const [k, p] of afterLines) if (!beforeLines.has(k)) products.add(p);

  db.run(SQL_P.deleteLedgerConflicts, [id]);
  for (const k of result.conflicts) insertConflict(db, k);
}

type ProductLineRow = { entry_id: string; op_id: string; hlc: string; device_id: string; wall_time: number; line_no: number; qty_milli: number };

function refoldProduct(db: SqlDb, id: string): void {
  const ops = loadOpsOfProduct(db, id);
  const lines: SaleLineRef[] = db.all<ProductLineRow>(SQL_P.activeLinesOfProduct, [id]).map((r) => ({
    entryId: r.entry_id,
    productId: id,
    opId: r.op_id,
    hlc: r.hlc,
    deviceId: r.device_id,
    wallTime: r.wall_time,
    lineNo: r.line_no,
    qtyMilli: r.qty_milli,
  }));
  const r = foldProduct(ops, lines);
  db.run(SQL_P.deleteProductConflicts, [id]);
  db.run(SQL_P.deleteMoves, [id]);
  const p = r.product;
  if (!p) {
    db.run(SQL_P.deleteProduct, [id]);
    return;
  }
  db.run(SQL_P.upsertProduct, [
    p.id,
    p.name,
    normalizeName(p.name),
    p.unit,
    p.pricePaise,
    p.lowStockMilli,
    p.category,
    p.archived ? 1 : 0,
    p.stockMilli,
    p.soldCount,
    p.createdAt,
    p.createdHlc,
    p.updatedHlc,
  ]);
  for (const k of r.conflicts) insertConflict(db, k);
  writeStockMoves(db, id, ops);
}

/** Manual stock moves of one product, mirroring foldProduct: the first create's opening stock, the first op per moveId. */
function writeStockMoves(db: SqlDb, productId: string, ops: readonly SeqOp[]): void {
  let created = false;
  const moves = new Set<string>();
  for (const op of canonicalOps(ops)) {
    if (op.type === 'product.create') {
      if (created) continue;
      created = true;
      const q = op.payload.openingStockMilli;
      if (q > 0) db.run(SQL_P.insertMove, [`opening:${productId}`, productId, 'opening', q, null, null, op.hlc, op.wallTime, dayKeyIST(op.wallTime), op.deviceId, op.opId]);
    } else if (op.type === 'stock.adjust') {
      const p = op.payload;
      if (moves.has(p.moveId)) continue;
      moves.add(p.moveId);
      db.run(SQL_P.insertMove, [p.moveId, productId, p.reason, p.deltaMilli, p.expectedStockMilli, p.note, op.hlc, op.wallTime, dayKeyIST(op.wallTime), op.deviceId, op.opId]);
    }
  }
}

function refoldSettings(db: SqlDb): void {
  const r = foldSettings(loadOpsOfType(db, 'settings.update'));
  db.run(SQL_P.deleteSettings);
  for (const [key, v] of r.settings) db.run(SQL_P.insertSetting, [key, JSON.stringify(v.value), v.hlc]);
  db.run(SQL_P.deleteSettingsConflicts);
  for (const k of r.conflicts) insertConflict(db, k);
}

function refoldResolutions(db: SqlDb): void {
  const r = foldResolutions(loadOpsOfType(db, 'conflict.resolve'));
  db.run(SQL_P.deleteResolutions);
  for (const x of r.values()) db.run(SQL_P.insertResolution, [x.conflictId, x.opId, x.action, x.hlc, x.deviceId, x.wallTime]);
}
