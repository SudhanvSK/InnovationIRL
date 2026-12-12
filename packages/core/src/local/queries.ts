// Read queries over the SQL projections (plan.md 8.6). Each is a plain function of a ReadDb.
// GOLDEN EXAMPLE: listCustomers. Copy its shape for every query: typed params, one SQL string with `?`
// placeholders (never string-concatenate user input), a Row type in snake_case, a small mapper to the view type.
import { WALKIN_CUSTOMER_ID, type PayMethod, type Unit } from '../model/primitives';
import type { OpType } from '../model/ops';
import type { SqlParams, ReadDb } from './sqlDb';
import type {
  AuditCategory,
  AuditItem,
  ConflictAction,
  ConflictKind,
  ConflictView,
  CustomerDetail,
  CustomerListItem,
  CustomerStatement,
  DashboardView,
  EntryDetail,
  EntryKind,
  EntryListItem,
  EntryStatus,
  OutboxItem,
  ProductDetail,
  ProductListItem,
  SaleLineView,
  ShopSettings,
  StockMoveItem,
} from '../model/views';
import { normalizeName } from '../lib/text';
import { buildConflictView, type ConflictNames } from '../fold/conflicts';
import type { ConflictRecord, ResolutionState } from '../fold/types';
import { describeOp, entrySummary, type EntryKindLookup } from './describe';
import { rowToOp, type FoldRow } from './opsStore';

export type CustomerListParams = { search?: string; sort?: 'name' | 'balance' | 'recent'; includeArchived?: boolean };
export type ProductListParams = { search?: string; lowOnly?: boolean; includeArchived?: boolean };
export type AuditParams = { category?: AuditCategory; customerId?: string; productId?: string; limit?: number };

// ---------------------------------------------------------------------------------------------
// GOLDEN: listCustomers
// ---------------------------------------------------------------------------------------------

type CustomerRow = {
  id: string;
  name: string;
  phone: string | null;
  balance_paise: number;
  last_activity_at: number | null;
  archived: number;
  merged_into_id: string | null;
  credit_limit_paise: number | null;
  has_conflict: number;
};

const CUSTOMER_COLUMNS = `
  c.id, c.name, c.phone, c.balance_paise, c.last_activity_at, c.archived, c.merged_into_id, c.credit_limit_paise,
  EXISTS (
    SELECT 1 FROM conflicts k
    WHERE k.customer_id = c.id AND NOT EXISTS (SELECT 1 FROM resolutions r WHERE r.conflict_id = k.id)
  ) AS has_conflict`;

function toCustomerListItem(r: CustomerRow): CustomerListItem {
  return {
    id: r.id,
    name: r.name,
    phone: r.phone,
    balancePaise: r.balance_paise,
    lastActivityAt: r.last_activity_at,
    archived: r.archived === 1,
    mergedIntoId: r.merged_into_id,
    hasOpenConflict: r.has_conflict === 1,
    overLimit: r.credit_limit_paise !== null && r.balance_paise > r.credit_limit_paise,
  };
}

/** Escape % and _ so user text is matched literally inside LIKE '%...%' ESCAPE '\'. */
function likeContains(text: string): string {
  return `%${text.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
}

const CUSTOMER_ORDER: Record<NonNullable<CustomerListParams['sort']>, string> = {
  name: 'c.name_norm ASC, c.id ASC',
  balance: 'c.balance_paise DESC, c.name_norm ASC, c.id ASC',
  recent: 'COALESCE(c.last_activity_at, 0) DESC, c.name_norm ASC, c.id ASC',
};

/** Customers for the list screen: search by name or phone, never the walk-in customer, never merged members. */
export function listCustomers(db: ReadDb, p: CustomerListParams = {}): CustomerListItem[] {
  const where: string[] = ['c.id != ?', 'c.merged_into_id IS NULL'];
  const params: SqlParams = [WALKIN_CUSTOMER_ID];

  if (!p.includeArchived) where.push('c.archived = 0');

  const search = normalizeName(p.search ?? '');
  if (search !== '') {
    const digits = search.replace(/\D/g, '');
    if (digits.length >= 3) {
      where.push("(c.name_norm LIKE ? ESCAPE '\\' OR c.phone LIKE ?)");
      params.push(likeContains(search), likeContains(digits));
    } else {
      where.push("c.name_norm LIKE ? ESCAPE '\\'");
      params.push(likeContains(search));
    }
  }

  const sql = `SELECT ${CUSTOMER_COLUMNS} FROM customers c WHERE ${where.join(' AND ')} ORDER BY ${CUSTOMER_ORDER[p.sort ?? 'name']}`;
  return db.all<CustomerRow>(sql, params).map(toCustomerListItem);
}

// ---------------------------------------------------------------------------------------------
// Customers, entries
// ---------------------------------------------------------------------------------------------

/** Device id of built-in records (walk-in): shown as "System". */
const SYSTEM_DEVICE = 'd000000000';

function deviceLabel(name: string | null, id: string | null): string {
  if (name) return name;
  if (!id) return '';
  return id === SYSTEM_DEVICE ? 'System' : `Device ${id.slice(1, 5)}`;
}

/** The customer and the members merged into it (a merge representative shows the whole group's history). */
const GROUP_OF = '(SELECT id FROM customers WHERE id = ? OR merged_into_id = ?)';

type CustomerDetailRow = CustomerRow & {
  note: string | null;
  created_at: number;
  created_by_device: string;
  total_credit_paise: number;
  total_paid_paise: number;
  created_by_name: string | null;
};

export function getCustomer(db: ReadDb, id: string): CustomerDetail | null {
  const r = db.get<CustomerDetailRow>(
    `SELECT ${CUSTOMER_COLUMNS}, c.note, c.created_at, c.created_by_device, c.total_credit_paise, c.total_paid_paise, d.name AS created_by_name
     FROM customers c LEFT JOIN devices d ON d.id = c.created_by_device WHERE c.id = ?`,
    [id],
  );
  if (!r) return null;
  return {
    ...toCustomerListItem(r),
    note: r.note,
    creditLimitPaise: r.credit_limit_paise,
    createdAt: r.created_at,
    createdByDeviceName: deviceLabel(r.created_by_name, r.created_by_device),
    totalCreditPaise: r.total_credit_paise,
    totalPaidPaise: r.total_paid_paise,
  };
}

type EntryListRow = {
  id: string;
  customer_id: string;
  kind: EntryKind;
  amount_paise: number;
  status: EntryStatus;
  wall_time: number;
  day_key: string;
  method: PayMethod | null;
  note: string | null;
  reason: string | null;
  item_count: number;
  replaces_id: string | null;
  root_id: string;
  device_id: string;
  device_name: string | null;
  l_name: string | null;
  l_qty: number | null;
  l_unit: Unit | null;
};

const ENTRY_LIST_SELECT = `SELECT e.id, e.customer_id, e.kind, e.amount_paise, e.status, e.wall_time, e.day_key, e.method, e.note, e.reason,
  e.item_count, e.replaces_id, e.root_id, e.device_id, d.name AS device_name, l.name AS l_name, l.qty_milli AS l_qty, l.unit AS l_unit
  FROM entries e LEFT JOIN devices d ON d.id = e.device_id LEFT JOIN entry_lines l ON l.entry_id = e.id AND l.line_no = 0`;

function toEntryListItem(r: EntryListRow): EntryListItem {
  const firstLine = r.l_name !== null && r.l_qty !== null && r.l_unit !== null ? { name: r.l_name, qtyMilli: r.l_qty, unit: r.l_unit } : null;
  return {
    id: r.id,
    customerId: r.customer_id,
    kind: r.kind,
    amountPaise: r.amount_paise,
    status: r.status,
    at: r.wall_time,
    dayKey: r.day_key,
    deviceName: deviceLabel(r.device_name, r.device_id),
    method: r.method,
    note: r.note,
    itemCount: r.item_count,
    summary: entrySummary({ kind: r.kind, method: r.method, reason: r.reason, itemCount: r.item_count, firstLine }),
    isCorrection: r.replaces_id !== null,
  };
}

/** Every entry of the customer (and of the customers merged into it), newest first, every status. */
export function listCustomerEntries(db: ReadDb, customerId: string): EntryListItem[] {
  return db
    .all<EntryListRow>(`${ENTRY_LIST_SELECT} WHERE e.customer_id IN ${GROUP_OF} ORDER BY e.hlc DESC, e.id DESC`, [customerId, customerId])
    .map(toEntryListItem);
}

type LineRow = { product_id: string; name: string; unit: Unit; qty_milli: number; unit_price_paise: number; line_total_paise: number };

function toLineView(l: LineRow): SaleLineView {
  return { productId: l.product_id, name: l.name, unit: l.unit, qtyMilli: l.qty_milli, unitPricePaise: l.unit_price_paise, lineTotalPaise: l.line_total_paise };
}

export function getEntry(db: ReadDb, id: string): EntryDetail | null {
  const r = db.get<EntryListRow>(`${ENTRY_LIST_SELECT} WHERE e.id = ?`, [id]);
  if (!r) return null;
  const lines = db
    .all<LineRow>('SELECT product_id, name, unit, qty_milli, unit_price_paise, line_total_paise FROM entry_lines WHERE entry_id = ? ORDER BY line_no', [id])
    .map(toLineView);
  const history = db.all<EntryListRow>(`${ENTRY_LIST_SELECT} WHERE e.root_id = ? ORDER BY e.hlc ASC, e.id ASC`, [r.root_id]).map(toEntryListItem);
  const c = db.get<{ name: string; archived: number }>('SELECT name, archived FROM customers WHERE id = ?', [r.customer_id]);
  const open = r.status === 'active' && c !== undefined && c.archived === 0;
  const walkinPayment = r.customer_id === WALKIN_CUSTOMER_ID && r.kind === 'payment';
  return {
    ...toEntryListItem(r),
    lines,
    reason: r.reason,
    history,
    canVoid: open,
    canCorrect: open && r.kind !== 'adjustment' && !walkinPayment,
    customerName: c?.name ?? '',
  };
}

// ---------------------------------------------------------------------------------------------
// Products, stock
// ---------------------------------------------------------------------------------------------

type ProductRow = {
  id: string;
  name: string;
  unit: Unit;
  price_paise: number;
  stock_milli: number;
  low_stock_milli: number;
  category: string | null;
  archived: number;
  created_at: number;
  sold_count: number;
};

const PRODUCT_COLUMNS = 'p.id, p.name, p.unit, p.price_paise, p.stock_milli, p.low_stock_milli, p.category, p.archived, p.created_at, p.sold_count';

/** Low = stock at or below the product's low stock level (so 0 of 0 is low: out of stock). */
const IS_LOW = 'p.stock_milli <= p.low_stock_milli';

function toProductListItem(r: ProductRow): ProductListItem {
  return {
    id: r.id,
    name: r.name,
    unit: r.unit,
    pricePaise: r.price_paise,
    stockMilli: r.stock_milli,
    lowStockMilli: r.low_stock_milli,
    isLow: r.stock_milli <= r.low_stock_milli,
    isNegative: r.stock_milli < 0,
    category: r.category,
    archived: r.archived === 1,
  };
}

export function listProducts(db: ReadDb, p: ProductListParams = {}): ProductListItem[] {
  const where: string[] = [];
  const params: SqlParams = [];
  if (!p.includeArchived) where.push('p.archived = 0');
  if (p.lowOnly) where.push(IS_LOW);
  const search = normalizeName(p.search ?? '');
  if (search !== '') {
    where.push("p.name_norm LIKE ? ESCAPE '\\'");
    params.push(likeContains(search));
  }
  const sql = `SELECT ${PRODUCT_COLUMNS} FROM products p ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY p.name_norm ASC, p.id ASC`;
  return db.all<ProductRow>(sql, params).map(toProductListItem);
}

export function getProduct(db: ReadDb, id: string): ProductDetail | null {
  const r = db.get<ProductRow>(`SELECT ${PRODUCT_COLUMNS} FROM products p WHERE p.id = ?`, [id]);
  return r ? { ...toProductListItem(r), createdAt: r.created_at, soldCount: r.sold_count } : null;
}

type MoveRow = { id: string; kind: StockMoveItem['kind']; delta_milli: number; wall_time: number; hlc: string; note: string | null; device_id: string; device_name: string | null };
type SaleMoveRow = { entry_id: string; line_no: number; qty_milli: number; wall_time: number; hlc: string; status: EntryStatus; note: string | null; device_id: string; device_name: string | null };

/** Manual moves (opening, restock, count, ...) and sale lines of one product, newest first. Voided sales have active false. */
export function listStockMoves(db: ReadDb, productId: string): StockMoveItem[] {
  const out: (StockMoveItem & { hlc: string })[] = [];
  for (const m of db.all<MoveRow>(
    `SELECT m.id, m.kind, m.delta_milli, m.wall_time, m.hlc, m.note, m.device_id, d.name AS device_name
     FROM stock_moves m LEFT JOIN devices d ON d.id = m.device_id WHERE m.product_id = ?`,
    [productId],
  )) {
    out.push({ id: m.id, productId, kind: m.kind, deltaMilli: m.delta_milli, at: m.wall_time, deviceName: deviceLabel(m.device_name, m.device_id), note: m.note, entryId: null, active: true, hlc: m.hlc });
  }
  for (const s of db.all<SaleMoveRow>(
    `SELECT e.id AS entry_id, l.line_no, l.qty_milli, e.wall_time, e.hlc, e.status, e.note, e.device_id, d.name AS device_name
     FROM entry_lines l JOIN entries e ON e.id = l.entry_id LEFT JOIN devices d ON d.id = e.device_id WHERE l.product_id = ? AND e.kind = 'sale'`,
    [productId],
  )) {
    out.push({
      id: `${s.entry_id}:${s.line_no}`,
      productId,
      kind: 'sale',
      deltaMilli: -s.qty_milli,
      at: s.wall_time,
      deviceName: deviceLabel(s.device_name, s.device_id),
      note: s.note,
      entryId: s.entry_id,
      active: s.status === 'active',
      hlc: s.hlc,
    });
  }
  out.sort((a, b) => (a.hlc < b.hlc ? 1 : a.hlc > b.hlc ? -1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return out.map(({ hlc, ...item }) => {
    void hlc;
    return item;
  });
}

export function listRecentCustomers(db: ReadDb, limit = 6): CustomerListItem[] {
  return db
    .all<CustomerRow>(
      `SELECT ${CUSTOMER_COLUMNS} FROM customers c WHERE c.id != ? AND c.merged_into_id IS NULL AND c.archived = 0
       ORDER BY ${CUSTOMER_ORDER.recent} LIMIT ?`,
      [WALKIN_CUSTOMER_ID, limit],
    )
    .map(toCustomerListItem);
}

export function listFrequentProducts(db: ReadDb, limit = 12): ProductListItem[] {
  return db
    .all<ProductRow>(`SELECT ${PRODUCT_COLUMNS} FROM products p WHERE p.archived = 0 ORDER BY p.sold_count DESC, p.name_norm ASC, p.id ASC LIMIT ?`, [limit])
    .map(toProductListItem);
}

// ---------------------------------------------------------------------------------------------
// Conflicts
// ---------------------------------------------------------------------------------------------

type ConflictRowJoined = {
  id: string;
  kind: ConflictKind;
  customer_id: string | null;
  product_id: string | null;
  detected_hlc: string;
  detail: string;
  r_op_id: string | null;
  r_action: ConflictAction | null;
  r_hlc: string | null;
  r_device_id: string | null;
  r_wall_time: number | null;
};

const CONFLICT_SELECT = `SELECT k.id, k.kind, k.customer_id, k.product_id, k.detected_hlc, k.detail, r.op_id AS r_op_id, r.action AS r_action,
  r.hlc AS r_hlc, r.device_id AS r_device_id, r.wall_time AS r_wall_time FROM conflicts k LEFT JOIN resolutions r ON r.conflict_id = k.id`;

/** Names for conflict texts, read from the device, customer and product projections. */
export function conflictNames(db: ReadDb): ConflictNames {
  const devices = new Map(db.all<{ id: string; name: string }>('SELECT id, name FROM devices').map((d) => [d.id, d.name]));
  const customers = new Map<string, string>();
  const products = new Map<string, string>();
  return {
    device: (id) => deviceLabel(devices.get(id) ?? null, id),
    customer: (id) => {
      let n = customers.get(id);
      if (n === undefined) {
        n = db.get<{ name: string }>('SELECT name FROM customers WHERE id = ?', [id])?.name ?? 'Unknown customer';
        customers.set(id, n);
      }
      return n;
    },
    product: (id) => {
      let n = products.get(id);
      if (n === undefined) {
        n = db.get<{ name: string }>('SELECT name FROM products WHERE id = ?', [id])?.name ?? 'Unknown product';
        products.set(id, n);
      }
      return n;
    },
  };
}

function toConflictView(r: ConflictRowJoined, names: ConflictNames): ConflictView {
  const record: ConflictRecord = { id: r.id, kind: r.kind, customerId: r.customer_id, productId: r.product_id, detectedHlc: r.detected_hlc, detail: JSON.parse(r.detail) as object };
  const resolution: ResolutionState | null =
    r.r_op_id !== null && r.r_action !== null
      ? { conflictId: r.id, opId: r.r_op_id, action: r.r_action, hlc: r.r_hlc ?? '', deviceId: r.r_device_id ?? '', wallTime: r.r_wall_time ?? 0 }
      : null;
  return buildConflictView(record, names, resolution);
}

export function listConflicts(db: ReadDb, status: 'open' | 'resolved' | 'all' = 'open'): ConflictView[] {
  const where = status === 'open' ? 'WHERE r.conflict_id IS NULL' : status === 'resolved' ? 'WHERE r.conflict_id IS NOT NULL' : '';
  const names = conflictNames(db);
  return db.all<ConflictRowJoined>(`${CONFLICT_SELECT} ${where} ORDER BY k.detected_hlc DESC, k.id ASC`).map((r) => toConflictView(r, names));
}

export function getConflict(db: ReadDb, id: string): ConflictView | null {
  const r = db.get<ConflictRowJoined>(`${CONFLICT_SELECT} WHERE k.id = ?`, [id]);
  return r ? toConflictView(r, conflictNames(db)) : null;
}

// ---------------------------------------------------------------------------------------------
// Audit, dashboard, outbox, settings, statement
// ---------------------------------------------------------------------------------------------

type AuditRow = {
  id: number;
  at: number;
  hlc: string;
  category: AuditCategory;
  action: string;
  summary: string;
  origin: 'local' | 'remote' | 'system';
  op_id: string | null;
  device_id: string | null;
  customer_id: string | null;
  product_id: string | null;
  entry_id: string | null;
  before_json: string | null;
  after_json: string | null;
  device_name: string | null;
};

function parseJsonObject(s: string | null): Record<string, unknown> | null {
  if (s === null) return null;
  try {
    const v = JSON.parse(s) as unknown;
    return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** History, newest first (default 100 rows, at most 1,000). A customer filter includes the customers merged into it. */
export function listAudit(db: ReadDb, p: AuditParams = {}): AuditItem[] {
  const where: string[] = [];
  const params: SqlParams = [];
  if (p.category) {
    where.push('a.category = ?');
    params.push(p.category);
  }
  if (p.customerId) {
    where.push(`(a.customer_id = ? OR a.customer_id IN ${GROUP_OF})`);
    params.push(p.customerId, p.customerId, p.customerId);
  }
  if (p.productId) {
    where.push('a.product_id = ?');
    params.push(p.productId);
  }
  const limit = Math.max(1, Math.min(1000, Math.floor(p.limit ?? 100)));
  params.push(limit);
  const sql = `SELECT a.id, a.at, a.hlc, a.category, a.action, a.summary, a.origin, a.op_id, a.device_id, a.customer_id, a.product_id, a.entry_id,
    a.before_json, a.after_json, d.name AS device_name FROM audit_log a LEFT JOIN devices d ON d.id = a.device_id
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY a.hlc DESC, a.id DESC LIMIT ?`;
  return db.all<AuditRow>(sql, params).map((r) => ({
    id: r.id,
    at: r.at,
    hlc: r.hlc,
    category: r.category,
    action: r.action,
    summary: r.summary,
    deviceName: deviceLabel(r.device_name, r.device_id),
    origin: r.origin,
    opId: r.op_id,
    customerId: r.customer_id,
    productId: r.product_id,
    entryId: r.entry_id,
    before: parseJsonObject(r.before_json),
    after: parseJsonObject(r.after_json),
  }));
}

/**
 * Home screen numbers for one IST day. Credit sales exclude walk-in, cash sales are walk-in sales, collected = payments of
 * credit customers (as Track D's daily summary). Receivable = net balance of every customer that is not merged into
 * another (a merge representative already holds its group's sum), so it equals the summary's due at end of day.
 */
export function getDashboard(db: ReadDb, dayKey: string): DashboardView {
  const W = WALKIN_CUSTOMER_ID;
  const day = db.get<{ credit: number; cash: number; collected: number; sales: number }>(
    `SELECT COALESCE(SUM(CASE WHEN kind = 'sale' AND customer_id != ? THEN amount_paise ELSE 0 END), 0) AS credit,
       COALESCE(SUM(CASE WHEN kind = 'sale' AND customer_id = ? THEN amount_paise ELSE 0 END), 0) AS cash,
       COALESCE(SUM(CASE WHEN kind = 'payment' AND customer_id != ? THEN -amount_paise ELSE 0 END), 0) AS collected,
       COALESCE(SUM(CASE WHEN kind = 'sale' THEN 1 ELSE 0 END), 0) AS sales
     FROM entries WHERE status = 'active' AND day_key = ?`,
    [W, W, W, dayKey],
  );
  const n = (sql: string, params: SqlParams = []) => db.get<{ n: number }>(sql, params)?.n ?? 0;
  return {
    dayKey,
    creditSalesPaise: day?.credit ?? 0,
    cashSalesPaise: day?.cash ?? 0,
    collectedPaise: day?.collected ?? 0,
    receivablePaise: n('SELECT COALESCE(SUM(balance_paise), 0) AS n FROM customers WHERE id != ? AND merged_into_id IS NULL', [W]),
    salesCount: day?.sales ?? 0,
    lowStockCount: n(`SELECT COUNT(*) AS n FROM products p WHERE p.archived = 0 AND ${IS_LOW}`),
    openConflictCount: n('SELECT COUNT(*) AS n FROM conflicts k WHERE NOT EXISTS (SELECT 1 FROM resolutions r WHERE r.conflict_id = k.id)'),
    pendingOpCount: n("SELECT COUNT(*) AS n FROM ops WHERE sync_status = 'pending'"),
  };
}

type OutboxRow = FoldRow & { sync_status: OutboxItem['status']; reject_code: string | null };

/** Kind of an entry, for history texts of voids. */
export function entryKindOf(db: ReadDb): EntryKindLookup {
  return (entryId) => db.get<{ kind: EntryKind }>('SELECT kind FROM entries WHERE id = ?', [entryId])?.kind ?? null;
}

/** This phone's own ops, newest first (pending, acked and rejected). */
export function listOutbox(db: ReadDb, limit = 50): OutboxItem[] {
  const kindOf = entryKindOf(db);
  return db
    .all<OutboxRow>(
      `SELECT op_id, hlc, device_id, wall_time, known_seq, type, payload, server_seq, sync_status, reject_code FROM ops
       WHERE origin = 'local' ORDER BY local_seq DESC LIMIT ?`,
      [limit],
    )
    .map((r) => ({
      opId: r.op_id,
      type: r.type as OpType,
      hlc: r.hlc,
      wallTime: r.wall_time,
      status: r.sync_status,
      serverSeq: r.server_seq,
      rejectCode: r.reject_code,
      summary: describeOp(rowToOp(r), kindOf).summary,
    }));
}

export const DEFAULT_SETTINGS: ShopSettings = { shopName: 'My Shop', ownerPhone: null, upiId: null, lowStockDefaultMilli: 5000, reminderFooter: null };

export function getSettings(db: ReadDb): ShopSettings {
  const out: ShopSettings = { ...DEFAULT_SETTINGS };
  const target = out as Record<string, unknown>;
  for (const r of db.all<{ key: string; value: string }>('SELECT key, value FROM settings')) {
    if (!(r.key in DEFAULT_SETTINGS)) continue;
    try {
      target[r.key] = JSON.parse(r.value) as unknown;
    } catch {
      // a broken row keeps the default
    }
  }
  return out;
}

/** Statement for one customer (reminders, share): only that customer's own data, active entries oldest first. */
export function getCustomerStatement(db: ReadDb, customerId: string, now: number): CustomerStatement | null {
  const c = db.get<{ id: string; name: string; phone: string | null; balance_paise: number }>('SELECT id, name, phone, balance_paise FROM customers WHERE id = ?', [
    customerId,
  ]);
  if (!c) return null;
  const s = getSettings(db);
  const rows = db.all<{ id: string; wall_time: number; day_key: string; kind: EntryKind; amount_paise: number; method: PayMethod | null; note: string | null }>(
    `SELECT e.id, e.wall_time, e.day_key, e.kind, e.amount_paise, e.method, e.note FROM entries e
     WHERE e.status = 'active' AND e.customer_id IN ${GROUP_OF} ORDER BY e.hlc ASC, e.id ASC`,
    [customerId, customerId],
  );
  const lines = new Map<string, SaleLineView[]>();
  for (const l of db.all<LineRow & { entry_id: string }>(
    `SELECT l.entry_id, l.product_id, l.name, l.unit, l.qty_milli, l.unit_price_paise, l.line_total_paise FROM entry_lines l
     JOIN entries e ON e.id = l.entry_id WHERE e.status = 'active' AND e.customer_id IN ${GROUP_OF} ORDER BY l.entry_id, l.line_no`,
    [customerId, customerId],
  )) {
    const list = lines.get(l.entry_id);
    if (list) list.push(toLineView(l));
    else lines.set(l.entry_id, [toLineView(l)]);
  }
  let lastPaymentAt: number | null = null;
  for (const r of rows) if (r.kind === 'payment' && (lastPaymentAt === null || r.wall_time > lastPaymentAt)) lastPaymentAt = r.wall_time;
  return {
    shop: { name: s.shopName, phone: s.ownerPhone, upiId: s.upiId },
    customer: { id: c.id, name: c.name, phone: c.phone },
    balancePaise: c.balance_paise,
    asOf: now,
    lastPaymentAt,
    entries: rows.map((r) => ({
      at: r.wall_time,
      dayKey: r.day_key,
      kind: r.kind,
      amountPaise: r.amount_paise,
      method: r.method,
      note: r.note,
      lines: lines.get(r.id) ?? [],
    })),
  };
}
