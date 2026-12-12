// Local engine: the single entry point the app, scenario runner and seed generator use (plan.md 8.5).
// Commands (commands.ts) and sync entry points (applyRemote, markPushResults) write ops and project them in ONE
// transaction each (projector.ts); reads are plain SQL over the projections (queries.ts).
import { formatHlc, parseHlc, receive, tick, type HlcState } from '../lib/hlc';
import { dayKeyIST } from '../lib/time';
import type { Result } from '../model/errors';
import { OpSchema } from '../model/ops';
import { stateChecksum } from '../fold/checksum';
import { foldShop } from '../fold/foldShop';
import { CmdError, createCommands } from './commands';
import { describeOp } from './describe';
import { checkIntegrity } from './integrity';
import { insertOp, loadFoldOps, rowToOp, SQL_OPS, type FoldRow, type StatusRow } from './opsStore';
import { ensureWalkin, project, projectLocalAppend, rebuildProjections } from './projector';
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
/** A history row that is not an op (sync results, security events). Summaries carry no customer data. */
export type EngineEvent = { category: 'sync' | 'security' | 'system'; action: string; summary: string; after?: Record<string, unknown> };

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
  /** Write a history row with a fresh clock tick (the sync client's push, pull, checksum and error rows). */
  logEvent(e: EngineEvent): void;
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

/** A remote HLC this far ahead of local time writes a sync.clock_skew history row (plan.md 6.1). */
const SKEW_ALARM_MS = 5 * 60_000;

const SQL_AUDIT = {
  insert: `INSERT OR IGNORE INTO audit_log (hlc, at, category, action, origin, op_id, device_id, customer_id, product_id, entry_id, summary, before_json, after_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  upsertDevice: 'INSERT INTO devices (id, name, is_simulator) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, is_simulator = excluded.is_simulator',
  entryKind: 'SELECT kind FROM entries WHERE id = ?',
} as const;

const json = (v: Record<string, unknown> | null | undefined) => (v ? JSON.stringify(v) : null);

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

  /** Tick the clock for wall time t and persist it (meta.hlc_last is written in the caller's transaction). */
  function issueHlc(t: number): string {
    const s = tick(loadClock(), t);
    const hlc = formatHlc(s.pt, s.c, deviceId);
    meta.set('hlc_last', hlc);
    return hlc;
  }

  const clock = {
    last(): string {
      return meta.get('hlc_last') ?? '';
    },
    next(): string {
      return issueHlc(now());
    },
    observe(remoteHlc: string): void {
      const s = receive(loadClock(), remoteHlc, now());
      meta.set('hlc_last', formatHlc(s.pt, s.c, deviceId));
    },
  };

  const knownSeq = (): number => {
    const n = Number(meta.get('sync_cursor') ?? '0');
    return Number.isSafeInteger(n) && n >= 0 ? n : 0;
  };

  const kindOf = (entryId: string) => db.get<{ kind: 'sale' | 'payment' | 'adjustment' }>(SQL_AUDIT.entryKind, [entryId])?.kind ?? null;

  function auditOp(op: Op, origin: 'local' | 'remote'): void {
    const d = describeOp(op, kindOf);
    db.run(SQL_AUDIT.insert, [op.hlc, op.wallTime, d.category, d.action, origin, op.opId, op.deviceId, d.customerId, d.productId, d.entryId, d.summary, json(d.before), json(d.after)]);
  }

  type LocalEvent = { category: AuditItem['category']; action: string; summary: string; customerId?: string | null; productId?: string | null; entryId?: string | null; after?: Record<string, unknown> };

  /** History row for something that is not an op (conflict found, op rejected, clock skew): a fresh clock tick. */
  function auditEvent(e: LocalEvent): void {
    const t = now();
    db.run(SQL_AUDIT.insert, [issueHlc(t), t, e.category, e.action, 'system', null, deviceId, e.customerId ?? null, e.productId ?? null, e.entryId ?? null, e.summary, null, json(e.after)]);
  }

  function auditNewConflicts(ids: readonly string[]): void {
    for (const id of ids) {
      const v = Q.getConflict(db, id);
      if (!v) continue;
      auditEvent({ category: 'conflict', action: 'conflict.detected', summary: `Conflict found: ${v.title}`, customerId: v.customerId, productId: v.productId, after: { conflictId: id, kind: v.kind } });
    }
  }

  /** Insert local ops (parsed by OpSchema first, so names are trimmed exactly as on the server), project, history. */
  function commitLocal(ops: Op[]): void {
    const insertedAt = now();
    const parsed = ops.map((op) => {
      const r = OpSchema.safeParse(op);
      if (!r.success) {
        const issue = r.error.issues[0];
        throw new CmdError('VALIDATION', issue?.message ?? 'Invalid value', issue ? issue.path.join('.') : undefined);
      }
      return r.data;
    });
    for (const op of parsed) insertOp(db, op, { origin: 'local', status: 'pending', serverSeq: null, insertedAt });
    const res = projectLocalAppend(db, parsed) ?? project(db, parsed);
    for (const op of parsed) auditOp(op, 'local');
    auditNewConflicts(res.newConflictIds);
  }

  const cmd: LocalCommands = createCommands({ db, deviceId, now, issueHlc, knownSeq, commitLocal });

  // Every engine knows itself and the walk-in customer (names in lists, the walk-in row in the checksum).
  db.run(SQL_AUDIT.upsertDevice, [deviceId, deviceName, 0]);
  ensureWalkin(db);

  /**
   * Own ops that went from pending to acked. The seq matters to the fold only through concurrency: a pending op L
   * (seq = +infinity) and an op X of another device are concurrent only if X.serverSeq > L.knownSeq. If no such op is
   * on this phone, L is concurrent with nothing before or after the ack, and nothing needs a refold (the common case:
   * nobody else's ops were pulled between writing L and sending it).
   */
  function acksThatMatter(acked: readonly Op[]): Op[] {
    if (acked.length === 0) return [];
    const maxOther = db.get<{ m: number | null }>(SQL_OPS.maxOtherSeq, [deviceId])?.m ?? 0;
    return acked.filter((op) => maxOther > op.knownSeq);
  }

  function applyRemote(serverOps: ServerOp[], m: ApplyRemoteMeta): ApplyRemoteResult {
    return db.tx(() => {
      const insertedAt = now();
      const changed: Op[] = [];
      const fresh: Op[] = [];
      const acked: Op[] = [];
      let maxHlc: string | null = null;
      for (const so of serverOps) {
        const op = so.op;
        if (maxHlc === null || op.hlc > maxHlc) maxHlc = op.hlc;
        const row = db.get<StatusRow>(SQL_OPS.byId, [op.opId]);
        if (!row) {
          insertOp(db, op, { origin: 'remote', status: 'acked', serverSeq: so.serverSeq, insertedAt });
          changed.push(op);
          fresh.push(op);
        } else if (row.sync_status !== 'acked' || row.server_seq !== so.serverSeq) {
          // Own op whose ack was lost (or a stale local state): the server's seq is the truth (plan.md 6.4).
          db.run(SQL_OPS.setAcked, [so.serverSeq, op.opId]);
          if (row.sync_status === 'pending' && row.device_id === deviceId) acked.push(rowToOp(row));
          else changed.push(rowToOp(row));
        }
      }
      changed.push(...acksThatMatter(acked));
      if (maxHlc !== null) {
        clock.observe(maxHlc);
        const ahead = parseHlc(maxHlc).pt - now();
        if (ahead > SKEW_ALARM_MS) {
          auditEvent({ category: 'sync', action: 'sync.clock_skew', summary: `Another phone's clock is ${Math.round(ahead / 60_000)} min ahead of this phone`, after: { aheadMs: ahead } });
        }
      }
      const res = changed.length > 0 ? project(db, changed) : { newConflictIds: [] };
      for (const op of fresh) auditOp(op, 'remote');
      auditNewConflicts(res.newConflictIds);
      for (const d of m.devices ?? []) db.run(SQL_AUDIT.upsertDevice, [d.id, d.id === deviceId ? deviceName : d.name, d.isSimulator ? 1 : 0]);
      meta.set('sync_cursor', String(m.nextAfter));
      return { inserted: fresh.length, newConflictIds: res.newConflictIds };
    });
  }

  function markPushResults(results: OpResult[]): void {
    db.tx(() => {
      const changed: Op[] = [];
      const acked: Op[] = [];
      const rejected: { op: Op; code: string; message: string }[] = [];
      for (const r of results) {
        const row = db.get<StatusRow>(SQL_OPS.byId, [r.opId]);
        if (!row) continue;
        if (r.status === 'rejected') {
          if (row.sync_status === 'rejected') continue;
          const code = r.error?.code ?? 'INVALID_VALUE';
          const message = r.error?.message ?? '';
          db.run(SQL_OPS.setRejected, [code, message, r.opId]);
          const op = rowToOp(row);
          changed.push(op);
          rejected.push({ op, code, message });
        } else if (r.serverSeq !== null && (row.sync_status !== 'acked' || row.server_seq !== r.serverSeq)) {
          // The seq can change concurrency (an acked adjustment can now be stale): see acksThatMatter.
          db.run(SQL_OPS.setAcked, [r.serverSeq, r.opId]);
          if (row.sync_status === 'pending' && row.device_id === deviceId) acked.push(rowToOp(row));
          else changed.push(rowToOp(row));
        }
      }
      changed.push(...acksThatMatter(acked));
      if (changed.length === 0) return;
      const res = project(db, changed);
      for (const x of rejected) {
        const d = describeOp(x.op, kindOf);
        auditEvent({
          category: 'sync',
          action: 'sync.rejected',
          summary: `Rejected by server: ${x.code} (${d.summary})`,
          customerId: d.customerId,
          productId: d.productId,
          entryId: d.entryId,
          after: { opId: x.op.opId, code: x.code, message: x.message.slice(0, 200) },
        });
      }
      auditNewConflicts(res.newConflictIds);
    });
  }

  let checksumCache: { key: string; value: string } | null = null;
  function checksum(): string {
    const k = db.get<{ n: number; s: number; r: number }>(SQL_OPS.stateKey);
    const key = `${k?.n ?? 0}:${k?.s ?? 0}:${k?.r ?? 0}`;
    if (checksumCache?.key === key) return checksumCache.value;
    const value = stateChecksum(foldShop(loadFoldOps(db)));
    checksumCache = { key, value };
    return value;
  }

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
    applyRemote,
    markPushResults,
    pendingOps: (limit) => db.all<FoldRow>(SQL_OPS.pending, [Math.max(0, Math.floor(limit))]).map(rowToOp),
    exportOps: () => db.all<FoldRow>(SQL_OPS.allInOrder).map(rowToOp),
    logEvent: (e) => db.tx(() => auditEvent(e)),
    integrity: () => checkIntegrity(db, loadFoldOps(db), now()),
    rebuild: () => {
      db.tx(() => rebuildProjections(db));
      return checkIntegrity(db, loadFoldOps(db), now());
    },
    checksum,
    clock,
    meta,
  };
}
