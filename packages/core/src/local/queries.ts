// Read queries over the SQL projections (plan.md 8.6). Each is a plain function of a ReadDb.
// GOLDEN EXAMPLE: listCustomers. Copy its shape for every query: typed params, one SQL string with `?`
// placeholders (never string-concatenate user input), a Row type in snake_case, a small mapper to the view type.
import { WALKIN_CUSTOMER_ID } from '../model/primitives';
import type { SqlParams, ReadDb } from './sqlDb';
import type {
  AuditCategory,
  AuditItem,
  ConflictView,
  CustomerDetail,
  CustomerListItem,
  CustomerStatement,
  DashboardView,
  EntryDetail,
  EntryListItem,
  OutboxItem,
  ProductDetail,
  ProductListItem,
  ShopSettings,
  StockMoveItem,
} from '../model/views';
import { normalizeName } from '../lib/text';
import { dayKeyIST } from '../lib/time';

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
// Stubs: TODO(A3). They return empty results so screens can be built before A3 lands.
// ---------------------------------------------------------------------------------------------

export function getCustomer(db: ReadDb, id: string): CustomerDetail | null {
  void db;
  void id;
  return null; // TODO(A3)
}

export function listCustomerEntries(db: ReadDb, customerId: string): EntryListItem[] {
  void db;
  void customerId;
  return []; // TODO(A3)
}

export function getEntry(db: ReadDb, id: string): EntryDetail | null {
  void db;
  void id;
  return null; // TODO(A3)
}

export function listProducts(db: ReadDb, p: ProductListParams = {}): ProductListItem[] {
  void db;
  void p;
  return []; // TODO(A3)
}

export function getProduct(db: ReadDb, id: string): ProductDetail | null {
  void db;
  void id;
  return null; // TODO(A3)
}

export function listStockMoves(db: ReadDb, productId: string): StockMoveItem[] {
  void db;
  void productId;
  return []; // TODO(A3)
}

export function listRecentCustomers(db: ReadDb, limit = 6): CustomerListItem[] {
  return listCustomers(db, { sort: 'recent' }).slice(0, limit); // TODO(A3): dedicated SQL with LIMIT
}

export function listFrequentProducts(db: ReadDb, limit = 12): ProductListItem[] {
  void db;
  void limit;
  return []; // TODO(A3)
}

export function listConflicts(db: ReadDb, status: 'open' | 'resolved' | 'all' = 'open'): ConflictView[] {
  void db;
  void status;
  return []; // TODO(A3)
}

export function getConflict(db: ReadDb, id: string): ConflictView | null {
  void db;
  void id;
  return null; // TODO(A3)
}

export function listAudit(db: ReadDb, p: AuditParams = {}): AuditItem[] {
  void db;
  void p;
  return []; // TODO(A3)
}

export function getDashboard(db: ReadDb, dayKey: string): DashboardView {
  void db;
  return { dayKey, creditSalesPaise: 0, cashSalesPaise: 0, collectedPaise: 0, receivablePaise: 0, salesCount: 0, lowStockCount: 0, openConflictCount: 0, pendingOpCount: 0 }; // TODO(A3)
}

export function listOutbox(db: ReadDb, limit = 50): OutboxItem[] {
  void db;
  void limit;
  return []; // TODO(A3)
}

export const DEFAULT_SETTINGS: ShopSettings = { shopName: 'My Shop', ownerPhone: null, upiId: null, lowStockDefaultMilli: 5000, reminderFooter: null };

export function getSettings(db: ReadDb): ShopSettings {
  void db;
  return { ...DEFAULT_SETTINGS }; // TODO(A3)
}

export function getCustomerStatement(db: ReadDb, customerId: string, now: number): CustomerStatement | null {
  void db;
  void customerId;
  void now;
  void dayKeyIST;
  return null; // TODO(A3)
}
