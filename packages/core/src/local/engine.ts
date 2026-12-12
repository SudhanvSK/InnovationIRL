// Local engine: the single entry point the app, scenario runner and seed generator use (plan.md 8.5).
// Phase 0: reads run real SQL (queries.ts); writes return INTERNAL "Not implemented yet (A3)"; sync internals throw.
import { formatHlc, parseHlc, receive, tick, type HlcState } from '../lib/hlc';
import { dayKeyIST } from '../lib/time';
import { notImplemented, type Result } from '../model/errors';
import type {
  AdjustBalanceInput,
  CorrectEntryInput,
  CustomerInput,
  MergeCustomersInput,
  PaymentInput,
  ProductInput,
  ProductUpdateInput,
  ResolveConflictInput,
  SaleInput,
  SettingsInput,
  StockAdjustInput,
  VoidEntryInput,
} from '../model/inputs';
import type { DeviceInfo, OpResult, ServerOp } from '../model/api';
import type { Op } from '../model/ops';
import type {
  AuditItem,
  ConflictView,
  CustomerDetail,
  CustomerListItem,
  CustomerStatement,
  DashboardView,
  EntryDetail,
  EntryListItem,
  IntegrityReport,
  OutboxItem,
  ProductDetail,
  ProductListItem,
  ShopSettings,
  StockMoveItem,
  Warning,
} from '../model/views';
import * as Q from './queries';
import type { SqlDb } from './sqlDb';

export type MetaKey =
  | 'schema_version'
  | 'device_id'
  | 'device_name'
  | 'hlc_last'
  | 'sync_cursor'
  | 'server_epoch'
  | 'shop_id'
  | 'shop_code'
  | 'shop_name'
  | 'registered'
  | 'last_batch_json'
  | 'clock_offset_ms'
  | 'local_seq_next'
  | 'onboarded'
  | 'server_url';

export interface LocalCommands {
  checkSale(input: SaleInput): Warning[];
  recordSale(input: SaleInput): Result<{ entryId: string }>;
  recordPayment(input: PaymentInput): Result<{ entryId: string; warnings: Warning[] }>;
  adjustBalance(input: AdjustBalanceInput): Result<{ entryId: string }>;
  voidEntry(input: VoidEntryInput): Result<{ entryId: string }>;
  correctEntry(input: CorrectEntryInput): Result<{ newEntryId: string }>;
  createCustomer(input: CustomerInput): Result<{ customerId: string }>;
  updateCustomer(customerId: string, set: Partial<CustomerInput>): Result<{ customerId: string }>;
  setCustomerArchived(customerId: string, archived: boolean): Result<{ customerId: string }>;
  mergeCustomers(input: MergeCustomersInput): Result<{ representativeId: string }>;
  createProduct(input: ProductInput): Result<{ productId: string }>;
  updateProduct(productId: string, set: ProductUpdateInput): Result<{ productId: string }>;
  adjustStock(input: StockAdjustInput): Result<{ moveId: string }>;
  resolveConflict(input: ResolveConflictInput): Result<{ opIds: string[] }>;
  updateSettings(set: SettingsInput): Result<{ ok: true }>;
}

export interface LocalQueries {
  customers(p?: Q.CustomerListParams): CustomerListItem[];
  customer(id: string): CustomerDetail | null;
  customerEntries(customerId: string): EntryListItem[];
  entry(id: string): EntryDetail | null;
  products(p?: Q.ProductListParams): ProductListItem[];
  product(id: string): ProductDetail | null;
  stockMoves(productId: string): StockMoveItem[];
  recentCustomers(limit?: number): CustomerListItem[];
  frequentProducts(limit?: number): ProductListItem[];
  conflicts(status?: 'open' | 'resolved' | 'all'): ConflictView[];
  conflict(id: string): ConflictView | null;
  audit(p?: Q.AuditParams): AuditItem[];
  dashboard(dayKey?: string): DashboardView;
  outbox(limit?: number): OutboxItem[];
  settings(): ShopSettings;
  customerStatement(customerId: string): CustomerStatement | null;
}

export type ApplyRemoteMeta = { nextAfter: number; devices?: DeviceInfo[] };
export type ApplyRemoteResult = { inserted: number; newConflictIds: string[] };

export interface LocalEngine {
  readonly deviceId: string;
  readonly deviceName: string;
  readonly db: SqlDb;
  cmd: LocalCommands;
  q: LocalQueries;
  applyRemote(ops: ServerOp[], meta: ApplyRemoteMeta): ApplyRemoteResult;
  markPushResults(results: OpResult[]): void;
  pendingOps(limit: number): Op[];
  exportOps(): Op[];
  integrity(): IntegrityReport;
  rebuild(): IntegrityReport;
  checksum(): string;
  clock: {
    /** Last issued HLC string ('' before the first op). */
    last(): string;
    /** Issue the next HLC for a local op or event and persist it. */
    next(): string;
    /** Move the clock past a remote HLC. */
    observe(remoteHlc: string): void;
  };
  meta: {
    get(key: MetaKey): string | null;
    set(key: MetaKey, value: string): void;
  };
}

export type LocalEngineOptions = { db: SqlDb; deviceId: string; deviceName: string; now: () => number };

function notImpl(fn: string, task: string): never {
  throw new Error(`NOT_IMPLEMENTED: ${fn} (task ${task})`);
}

export function createLocalEngine(opts: LocalEngineOptions): LocalEngine {
  const { db, deviceId, deviceName, now } = opts;

  const meta = {
    get(key: MetaKey): string | null {
      return db.get<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key])?.value ?? null;
    },
    set(key: MetaKey, value: string): void {
      db.run('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
    },
  };

  function loadClock(): HlcState {
    const last = meta.get('hlc_last');
    if (!last) return { pt: 0, c: 0 };
    const p = parseHlc(last);
    return { pt: p.pt, c: p.c };
  }

  const clock = {
    last(): string {
      return meta.get('hlc_last') ?? '';
    },
    next(): string {
      const s = tick(loadClock(), now());
      const hlc = formatHlc(s.pt, s.c, deviceId);
      meta.set('hlc_last', hlc);
      return hlc;
    },
    observe(remoteHlc: string): void {
      const s = receive(loadClock(), remoteHlc, now());
      meta.set('hlc_last', formatHlc(s.pt, s.c, deviceId));
    },
  };

  const cmd: LocalCommands = {
    checkSale: () => [], // TODO(A3)
    recordSale: () => notImplemented(),
    recordPayment: () => notImplemented(),
    adjustBalance: () => notImplemented(),
    voidEntry: () => notImplemented(),
    correctEntry: () => notImplemented(),
    createCustomer: () => notImplemented(),
    updateCustomer: () => notImplemented(),
    setCustomerArchived: () => notImplemented(),
    mergeCustomers: () => notImplemented(),
    createProduct: () => notImplemented(),
    updateProduct: () => notImplemented(),
    adjustStock: () => notImplemented(),
    resolveConflict: () => notImplemented(),
    updateSettings: () => notImplemented(),
  };

  const q: LocalQueries = {
    customers: (p) => Q.listCustomers(db, p),
    customer: (id) => Q.getCustomer(db, id),
    customerEntries: (customerId) => Q.listCustomerEntries(db, customerId),
    entry: (id) => Q.getEntry(db, id),
    products: (p) => Q.listProducts(db, p),
    product: (id) => Q.getProduct(db, id),
    stockMoves: (productId) => Q.listStockMoves(db, productId),
    recentCustomers: (limit) => Q.listRecentCustomers(db, limit),
    frequentProducts: (limit) => Q.listFrequentProducts(db, limit),
    conflicts: (status) => Q.listConflicts(db, status),
    conflict: (id) => Q.getConflict(db, id),
    audit: (p) => Q.listAudit(db, p),
    dashboard: (dayKey) => Q.getDashboard(db, dayKey ?? dayKeyIST(now())),
    outbox: (limit) => Q.listOutbox(db, limit),
    settings: () => Q.getSettings(db),
    customerStatement: (customerId) => Q.getCustomerStatement(db, customerId, now()),
  };

  return {
    deviceId,
    deviceName,
    db,
    cmd,
    q,
    applyRemote: () => notImpl('applyRemote', 'A3'),
    markPushResults: () => notImpl('markPushResults', 'A3'),
    pendingOps: () => [], // TODO(A3)
    exportOps: () => [], // TODO(A3)
    integrity: () => notImpl('integrity', 'A3'),
    rebuild: () => notImpl('rebuild', 'A3'),
    checksum: () => '', // TODO(A3)
    clock,
    meta,
  };
}
