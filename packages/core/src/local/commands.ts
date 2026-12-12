// Write commands (plan.md 4.2, 8.5): validate, build op(s), then ONE transaction that inserts the ops (pending), projects
// them, writes history rows and persists the clock. Never throw: every outcome is a Result.
import { z } from 'zod';
import { uuidv7 } from '../lib/ids';
import { formatPaise, lineTotalOf } from '../lib/money';
import { formatQty } from '../lib/qty';
import { normalizePhone } from '../lib/text';
import { err, ok, type DomainErrorCode, type Result } from '../model/errors';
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
import type { Op, OpOf, OpType, PayloadOf } from '../model/ops';
import {
  AmountPaise,
  Int,
  LIMITS,
  Name,
  Note,
  PayMethod,
  QtyMilli,
  SignedPaise,
  StockReason,
  Unit,
  UnitPricePaise,
  UpiId,
  WALKIN_CUSTOMER_ID,
  type SaleLine,
} from '../model/primitives';
import type { ConflictAction, Warning } from '../model/views';
import type {
  CompetingCorrectionDetail,
  DuplicateCustomerDetail,
  DuplicatePaymentDetail,
  FieldConflictDetail,
  StaleAdjustmentDetail,
  VoidVsCorrectDetail,
  ArchivedWithBalanceDetail,
} from '../fold/conflicts';
import { getSettings } from './queries';
import type { LocalCommands } from './engine';
import type { SqlDb } from './sqlDb';

/** A user error raised inside a command; the transaction rolls back and the command returns it as a Result. */
export class CmdError extends Error {
  constructor(
    readonly code: DomainErrorCode,
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = 'CmdError';
  }
}

function fail(code: DomainErrorCode, message: string, field?: string): never {
  throw new CmdError(code, message, field);
}

/** Run a command body; user errors (CmdError) and unexpected errors both come back as a failed Result. */
export function guard<T>(fn: () => T): Result<T> {
  try {
    return ok(fn());
  } catch (e) {
    if (e instanceof CmdError) return err(e.code, e.message, e.field);
    return err('INTERNAL', e instanceof Error ? e.message : String(e));
  }
}

export type CommandContext = {
  db: SqlDb;
  deviceId: string;
  now: () => number;
  /** Tick the clock for time t and persist it in meta (inside the command's transaction). */
  issueHlc: (t: number) => string;
  /** meta.sync_cursor: the knownSeq of every new op. */
  knownSeq: () => number;
  /** Insert ops as local + pending, project them, write history. Runs inside the caller's transaction. */
  commitLocal: (ops: Op[]) => void;
};

// ---------------------------------------------------------------------------------------------
// Rows the commands read

type CustomerRow = {
  id: string;
  name: string;
  phone: string | null;
  note: string | null;
  credit_limit_paise: number | null;
  archived: number;
  merged_into_id: string | null;
  balance_paise: number;
};
type ProductRow = { id: string; name: string; unit: Unit; price_paise: number; low_stock_milli: number; category: string | null; archived: number; stock_milli: number };
type EntryRow = {
  id: string;
  customer_id: string;
  kind: 'sale' | 'payment' | 'adjustment';
  amount_paise: number;
  status: string;
  root_id: string;
  method: PayMethod | null;
  note: string | null;
  hlc: string;
  wall_time: number;
  device_id: string;
};
type LineRow = { product_id: string; name: string; unit: Unit; qty_milli: number; unit_price_paise: number; line_total_paise: number };

const ENTRY_COLS = 'id, customer_id, kind, amount_paise, status, root_id, method, note, hlc, wall_time, device_id';

function customerRow(db: SqlDb, id: unknown): CustomerRow | undefined {
  if (typeof id !== 'string') return undefined;
  return db.get<CustomerRow>(
    'SELECT id, name, phone, note, credit_limit_paise, archived, merged_into_id, balance_paise FROM customers WHERE id = ?',
    [id],
  );
}

function productRow(db: SqlDb, id: unknown): ProductRow | undefined {
  if (typeof id !== 'string') return undefined;
  return db.get<ProductRow>('SELECT id, name, unit, price_paise, low_stock_milli, category, archived, stock_milli FROM products WHERE id = ?', [id]);
}

function entryRow(db: SqlDb, id: unknown): EntryRow | undefined {
  if (typeof id !== 'string') return undefined;
  return db.get<EntryRow>(`SELECT ${ENTRY_COLS} FROM entries WHERE id = ?`, [id]);
}

function linesOf(db: SqlDb, entryId: string): SaleLine[] {
  return db
    .all<LineRow>('SELECT product_id, name, unit, qty_milli, unit_price_paise, line_total_paise FROM entry_lines WHERE entry_id = ? ORDER BY line_no', [entryId])
    .map((l) => ({ productId: l.product_id, name: l.name, unit: l.unit, qtyMilli: l.qty_milli, unitPricePaise: l.unit_price_paise, lineTotalPaise: l.line_total_paise }));
}

function requireCustomer(db: SqlDb, id: unknown, o: { walkin?: boolean; archived?: boolean } = {}): CustomerRow {
  const c = customerRow(db, id);
  if (!c) fail('NOT_FOUND', 'Customer not found', 'customerId');
  if (c.id === WALKIN_CUSTOMER_ID && !o.walkin) fail('NOT_ALLOWED', 'Not possible for walk-in (cash) sales', 'customerId');
  if (c.archived === 1 && !o.archived) fail('ARCHIVED', `${c.name} is archived. Unarchive the customer first.`, 'customerId');
  return c;
}

function requireProduct(db: SqlDb, id: unknown, field = 'productId'): ProductRow {
  const p = productRow(db, id);
  if (!p) fail('NOT_FOUND', 'Product not found', field);
  return p;
}

function requireEntry(db: SqlDb, id: unknown): EntryRow {
  const e = entryRow(db, id);
  if (!e) fail('NOT_FOUND', 'Entry not found', 'entryId');
  return e;
}

/**
 * The other half of a walk-in cash sale (sale.create + payment.create written by one command: same device, same wall
 * time, same amount). Voiding or correcting the sale does the same to its payment, so the walk-in balance stays 0.
 */
function walkinPair(db: SqlDb, e: EntryRow): EntryRow | undefined {
  if (e.customer_id !== WALKIN_CUSTOMER_ID) return undefined;
  if (e.kind === 'sale') {
    return db.get<EntryRow>(
      `SELECT ${ENTRY_COLS} FROM entries WHERE customer_id = ? AND kind = 'payment' AND status = 'active' AND device_id = ? AND wall_time = ?
       AND amount_paise = ? AND hlc > ? ORDER BY hlc ASC LIMIT 1`,
      [WALKIN_CUSTOMER_ID, e.device_id, e.wall_time, -e.amount_paise, e.hlc],
    );
  }
  if (e.kind === 'payment') {
    return db.get<EntryRow>(
      `SELECT ${ENTRY_COLS} FROM entries WHERE customer_id = ? AND kind = 'sale' AND status = 'active' AND device_id = ? AND wall_time = ?
       AND amount_paise = ? AND hlc < ? ORDER BY hlc DESC LIMIT 1`,
      [WALKIN_CUSTOMER_ID, e.device_id, e.wall_time, -e.amount_paise, e.hlc],
    );
  }
  return undefined;
}

// ---------------------------------------------------------------------------------------------
// Value checks (VALIDATION with the field name)

function parse<T>(schema: z.ZodType<T>, value: unknown, field: string, message: string): T {
  const r = schema.safeParse(value);
  if (!r.success) fail('VALIDATION', message, field);
  return r.data;
}

const rupees = (p: number) => formatPaise(p);
const nameOf = (v: unknown, field = 'name') => parse(Name, v, field, `Enter a name (1 to ${LIMITS.nameMax} characters)`);
const reasonOf = (v: unknown, field = 'reason') => parse(Name, v, field, `Enter a reason (1 to ${LIMITS.nameMax} characters)`);
const amountOf = (v: unknown, field: string) => parse(AmountPaise, v, field, `Enter an amount from ${rupees(1)} to ${rupees(LIMITS.maxAmountPaise)}`);
const methodOf = (v: unknown, field = 'method') => parse(PayMethod, v, field, 'Choose cash, UPI or other');
const unitOf = (v: unknown) => parse(Unit, v, 'unit', 'Choose a unit');
const priceOf = (v: unknown, field = 'pricePaise') => parse(UnitPricePaise, v, field, `Enter a price from ${rupees(1)} to ${rupees(LIMITS.maxUnitPricePaise)}`);
const qtyOf = (v: unknown, field: string) => parse(QtyMilli, v, field, 'Enter a quantity above 0');
const milliOf = (v: unknown, field: string) => parse(Int.min(0).max(LIMITS.maxQtyMilli), v, field, 'Enter a quantity of 0 or more');

function optText(v: unknown, field: string, schema: z.ZodType<string>, message: string): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v === 'string' && v.trim() === '') return null;
  return parse(schema, v, field, message);
}
const noteOf = (v: unknown, field = 'note') => optText(v, field, Note, `Keep the note under ${LIMITS.noteMax} characters`);
const categoryOf = (v: unknown) => optText(v, 'category', z.string().trim().max(30), 'Keep the category under 30 characters');
const upiOf = (v: unknown) => optText(v, 'upiId', UpiId, 'Enter a UPI ID like name@bank');

function phoneOf(v: unknown, field = 'phone'): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string') fail('VALIDATION', 'Enter a 10-digit mobile number', field);
  if (v.trim() === '') return null;
  return normalizePhone(v) ?? fail('VALIDATION', 'Enter a 10-digit mobile number', field);
}

function optAmountOf(v: unknown, field: string): number | null {
  if (v === undefined || v === null) return null;
  return amountOf(v, field);
}

/** Sale lines priced as entered, named from the product projection. */
function buildLines(db: SqlDb, lines: unknown): { lines: SaleLine[]; total: number } {
  if (!Array.isArray(lines) || lines.length === 0) fail('VALIDATION', 'Add at least one item', 'lines');
  if (lines.length > LIMITS.maxLinesPerSale) fail('VALIDATION', `At most ${LIMITS.maxLinesPerSale} items in one sale`, 'lines');
  const out = (lines as unknown[]).map((raw, i) => {
    const l = (raw ?? {}) as { productId?: unknown; qtyMilli?: unknown; unitPricePaise?: unknown };
    const p = requireProduct(db, l.productId, `lines.${i}.productId`);
    if (p.archived === 1) fail('ARCHIVED', `${p.name} is archived`, `lines.${i}.productId`);
    const qtyMilli = qtyOf(l.qtyMilli, `lines.${i}.qtyMilli`);
    const unitPricePaise = priceOf(l.unitPricePaise, `lines.${i}.unitPricePaise`);
    const lineTotalPaise = lineTotalOf(qtyMilli, unitPricePaise);
    if (lineTotalPaise < 1) fail('VALIDATION', `${p.name}: the line total is below ${rupees(1)}`, `lines.${i}.qtyMilli`);
    return { productId: p.id, name: p.name, unit: p.unit, qtyMilli, unitPricePaise, lineTotalPaise };
  });
  const total = out.reduce((s, l) => s + l.lineTotalPaise, 0);
  if (total > LIMITS.maxAmountPaise) fail('VALIDATION', `A sale can be at most ${rupees(LIMITS.maxAmountPaise)}`, 'lines');
  return { lines: out, total };
}

// ---------------------------------------------------------------------------------------------

type Builder = { add<T extends OpType>(type: T, payload: PayloadOf<T>): OpOf<T>; ops: Op[] };

export function createCommands(ctx: CommandContext): LocalCommands {
  const { db, deviceId, now } = ctx;

  /** Ops of one command share the wall time t; each gets its own HLC tick. */
  function builder(t: number): Builder {
    const knownSeq = ctx.knownSeq();
    const ops: Op[] = [];
    return {
      ops,
      add(type, payload) {
        const op = { opId: uuidv7(t), deviceId, hlc: ctx.issueHlc(t), wallTime: t, knownSeq, v: 1, type, payload } as OpOf<typeof type>;
        ops.push(op);
        return op;
      },
    };
  }

  /** One transaction: body reads and validates, returns the ops to write and the command's value. */
  function write<T>(body: (b: Builder, t: number) => T): Result<T> {
    return guard(() =>
      db.tx(() => {
        const t = now();
        const b = builder(t);
        const value = body(b, t);
        if (b.ops.length > 0) ctx.commitLocal(b.ops);
        return value;
      }),
    );
  }

  function saleOps(b: Builder, t: number, c: CustomerRow, lines: SaleLine[], total: number, note: string | null, paid: number, method: PayMethod): string {
    const entryId = uuidv7(t);
    b.add('sale.create', { lines, totalPaise: total, note, entryId, customerId: c.id, balanceBeforePaise: c.balance_paise });
    if (paid > 0) b.add('payment.create', { amountPaise: paid, method, note: null, entryId: uuidv7(t), customerId: c.id, balanceBeforePaise: c.balance_paise + total });
    return entryId;
  }

  function checkSale(input: SaleInput): Warning[] {
    try {
      const warnings: Warning[] = [];
      const need = new Map<string, number>();
      let total = 0;
      for (const l of input.lines ?? []) {
        if (!Number.isFinite(l.qtyMilli) || !Number.isFinite(l.unitPricePaise)) continue;
        if (!productRow(db, l.productId)) continue;
        need.set(l.productId, (need.get(l.productId) ?? 0) + l.qtyMilli);
        total += lineTotalOf(l.qtyMilli, l.unitPricePaise);
      }
      for (const [productId, qty] of need) {
        const p = productRow(db, productId);
        if (!p) continue;
        const after = p.stock_milli - qty;
        if (after < 0) {
          warnings.push({ code: 'OUT_OF_STOCK', message: `${p.name}: only ${formatQty(Math.max(0, p.stock_milli), p.unit)} in stock` });
        } else if (after <= p.low_stock_milli) {
          warnings.push({ code: 'LOW_STOCK', message: `${p.name} will be low on stock (${formatQty(after, p.unit)} left)` });
        }
      }
      const c = customerRow(db, input.customerId);
      if (c && c.id !== WALKIN_CUSTOMER_ID) {
        const paid = Number.isFinite(input.paidNowPaise) ? (input.paidNowPaise ?? 0) : 0;
        const after = c.balance_paise + total - paid;
        if (c.credit_limit_paise !== null && after > c.credit_limit_paise) {
          warnings.push({ code: 'OVER_CREDIT_LIMIT', message: `Balance will be ${rupees(after)}, over the credit limit of ${rupees(c.credit_limit_paise)}` });
        }
        if (paid > 0 && after < 0) warnings.push({ code: 'ADVANCE_PAYMENT', message: `${rupees(-after)} will be kept as an advance` });
      }
      return warnings;
    } catch {
      return [];
    }
  }

  return {
    checkSale,

    recordSale: (input) =>
      write((b, t) => {
        const c = requireCustomer(db, input.customerId, { walkin: true });
        const { lines, total } = buildLines(db, input.lines);
        const note = noteOf(input.note);
        const method = input.paidMethod === undefined ? 'cash' : methodOf(input.paidMethod, 'paidMethod');
        let paid = 0;
        if (c.id === WALKIN_CUSTOMER_ID) paid = total;
        else if (input.paidNowPaise !== undefined && input.paidNowPaise !== null && input.paidNowPaise !== 0) paid = amountOf(input.paidNowPaise, 'paidNowPaise');
        return { entryId: saleOps(b, t, c, lines, total, note, paid, method) };
      }),

    recordPayment: (input: PaymentInput) =>
      write((b, t) => {
        const c = requireCustomer(db, input.customerId);
        const amountPaise = amountOf(input.amountPaise, 'amountPaise');
        const method = methodOf(input.method);
        const note = noteOf(input.note);
        const entryId = uuidv7(t);
        b.add('payment.create', { amountPaise, method, note, entryId, customerId: c.id, balanceBeforePaise: c.balance_paise });
        const after = c.balance_paise - amountPaise;
        const warnings: Warning[] = after < 0 ? [{ code: 'ADVANCE_PAYMENT', message: `${rupees(-after)} will be kept as an advance` }] : [];
        return { entryId, warnings };
      }),

    adjustBalance: (input: AdjustBalanceInput) =>
      write((b, t) => {
        const c = requireCustomer(db, input.customerId);
        const target = parse(SignedPaise, input.targetBalancePaise, 'targetBalancePaise', 'Enter the new balance');
        const reason = reasonOf(input.reason);
        const expected = c.balance_paise;
        const delta = target - expected;
        if (delta === 0) fail('VALIDATION', `The balance is already ${rupees(target)}`, 'targetBalancePaise');
        if (Math.abs(delta) > LIMITS.maxAmountPaise) fail('VALIDATION', `One change can be at most ${rupees(LIMITS.maxAmountPaise)}`, 'targetBalancePaise');
        const entryId = uuidv7(t);
        b.add('balance.adjust', { entryId, customerId: c.id, deltaPaise: delta, expectedBalancePaise: expected, targetBalancePaise: target, reason });
        return { entryId };
      }),

    voidEntry: (input: VoidEntryInput) =>
      write((b) => {
        const e = requireEntry(db, input.entryId);
        if (e.status !== 'active') {
          fail('NOT_ALLOWED', e.status === 'superseded' ? 'This entry was corrected: open the latest version' : 'This entry is already voided', 'entryId');
        }
        requireCustomer(db, e.customer_id, { walkin: true });
        const reason = reasonOf(input.reason);
        const pair = walkinPair(db, e);
        for (const x of pair ? [e, pair] : [e]) b.add('entry.void', { targetEntryId: x.id, customerId: x.customer_id, reason });
        return { entryId: e.id };
      }),

    correctEntry: (input: CorrectEntryInput) =>
      write((b, t) => {
        const e = requireEntry(db, input.entryId);
        if (e.status !== 'active') {
          fail('NOT_ALLOWED', e.status === 'superseded' ? 'This entry was corrected: open the latest version' : 'A voided entry cannot be corrected', 'entryId');
        }
        if (e.kind === 'adjustment') fail('NOT_ALLOWED', 'A balance change cannot be corrected: set the balance again', 'entryId');
        const c = requireCustomer(db, e.customer_id, { walkin: true });
        const reason = reasonOf(input.reason);
        const newEntryId = uuidv7(t);
        if (e.kind === 'sale') {
          if (!input.sale) fail('VALIDATION', 'Enter the corrected sale', 'sale');
          const { lines, total } = buildLines(db, input.sale.lines);
          const note = noteOf(input.sale.note);
          b.add('entry.correct', { targetEntryId: e.id, customerId: e.customer_id, reason, replacement: { kind: 'sale', entryId: newEntryId, lines, totalPaise: total, note } });
          const pair = walkinPair(db, e);
          if (pair && -pair.amount_paise !== total) {
            b.add('entry.correct', {
              targetEntryId: pair.id,
              customerId: pair.customer_id,
              reason,
              replacement: { kind: 'payment', entryId: uuidv7(t), amountPaise: total, method: pair.method ?? 'cash', note: pair.note },
            });
          }
        } else {
          if (c.id === WALKIN_CUSTOMER_ID) fail('NOT_ALLOWED', 'Correct the cash sale instead', 'entryId');
          if (!input.payment) fail('VALIDATION', 'Enter the corrected payment', 'payment');
          const amountPaise = amountOf(input.payment.amountPaise, 'payment.amountPaise');
          const method = methodOf(input.payment.method, 'payment.method');
          const note = noteOf(input.payment.note, 'payment.note');
          b.add('entry.correct', { targetEntryId: e.id, customerId: e.customer_id, reason, replacement: { kind: 'payment', entryId: newEntryId, amountPaise, method, note } });
        }
        return { newEntryId };
      }),

    createCustomer: (input: CustomerInput) =>
      write((b, t) => {
        const name = nameOf(input.name);
        const phone = phoneOf(input.phone);
        const note = noteOf(input.note);
        const creditLimitPaise = optAmountOf(input.creditLimitPaise, 'creditLimitPaise');
        const customerId = uuidv7(t);
        b.add('customer.create', { customerId, name, phone, note, creditLimitPaise });
        return { customerId };
      }),

    updateCustomer: (customerId: string, set: Partial<CustomerInput>) =>
      write((b) => {
        const c = requireCustomer(db, customerId);
        const next: PayloadOf<'customer.update'>['set'] = {};
        const prev: PayloadOf<'customer.update'>['prev'] = {};
        if (set.name !== undefined) {
          const v = nameOf(set.name);
          if (v !== c.name) [next.name, prev.name] = [v, c.name];
        }
        if (set.phone !== undefined) {
          const v = phoneOf(set.phone);
          if (v !== c.phone) [next.phone, prev.phone] = [v, c.phone];
        }
        if (set.note !== undefined) {
          const v = noteOf(set.note);
          if (v !== c.note) [next.note, prev.note] = [v, c.note];
        }
        if (set.creditLimitPaise !== undefined) {
          const v = optAmountOf(set.creditLimitPaise, 'creditLimitPaise');
          if (v !== c.credit_limit_paise) [next.creditLimitPaise, prev.creditLimitPaise] = [v, c.credit_limit_paise];
        }
        if (Object.keys(next).length > 0) b.add('customer.update', { customerId: c.id, set: next, prev });
        return { customerId: c.id };
      }),

    setCustomerArchived: (customerId: string, archived: boolean) =>
      write((b) => {
        const c = requireCustomer(db, customerId, { archived: true });
        if (typeof archived !== 'boolean') fail('VALIDATION', 'archived must be true or false', 'archived');
        if ((c.archived === 1) === archived) return { customerId: c.id };
        if (archived) {
          if (c.merged_into_id) fail('NOT_ALLOWED', 'This customer was merged into another one: archive that customer instead', 'customerId');
          if (c.balance_paise !== 0) fail('HAS_BALANCE', `Balance is ${rupees(c.balance_paise)}. Settle it before archiving.`, 'customerId');
        }
        b.add('customer.update', { customerId: c.id, set: { archived }, prev: { archived: !archived } });
        return { customerId: c.id };
      }),

    mergeCustomers: (input: MergeCustomersInput) => {
      const r = write((b) => {
        if (input.sourceId === input.targetId) fail('VALIDATION', 'Pick two different customers', 'targetId');
        const s = requireCustomer(db, input.sourceId);
        const t = requireCustomer(db, input.targetId);
        if ((s.merged_into_id ?? s.id) === (t.merged_into_id ?? t.id)) return;
        b.add('customer.merge', { sourceId: s.id, targetId: t.id });
      });
      if (!r.ok) return r;
      const row = customerRow(db, input.sourceId);
      return ok({ representativeId: row?.merged_into_id ?? input.sourceId });
    },

    createProduct: (input: ProductInput) =>
      write((b, t) => {
        const name = nameOf(input.name);
        const unit = unitOf(input.unit);
        const pricePaise = priceOf(input.pricePaise);
        const lowStockMilli = milliOf(input.lowStockMilli, 'lowStockMilli');
        const category = categoryOf(input.category);
        const openingStockMilli = input.openingStockMilli === undefined ? 0 : milliOf(input.openingStockMilli, 'openingStockMilli');
        const productId = uuidv7(t);
        b.add('product.create', { productId, name, unit, pricePaise, lowStockMilli, category, openingStockMilli });
        return { productId };
      }),

    updateProduct: (productId: string, set: ProductUpdateInput) =>
      write((b) => {
        const p = requireProduct(db, productId);
        const next: PayloadOf<'product.update'>['set'] = {};
        const prev: PayloadOf<'product.update'>['prev'] = {};
        if (set.name !== undefined) {
          const v = nameOf(set.name);
          if (v !== p.name) [next.name, prev.name] = [v, p.name];
        }
        if (set.unit !== undefined) {
          const v = unitOf(set.unit);
          if (v !== p.unit) [next.unit, prev.unit] = [v, p.unit];
        }
        if (set.pricePaise !== undefined) {
          const v = priceOf(set.pricePaise);
          if (v !== p.price_paise) [next.pricePaise, prev.pricePaise] = [v, p.price_paise];
        }
        if (set.lowStockMilli !== undefined) {
          const v = milliOf(set.lowStockMilli, 'lowStockMilli');
          if (v !== p.low_stock_milli) [next.lowStockMilli, prev.lowStockMilli] = [v, p.low_stock_milli];
        }
        if (set.category !== undefined) {
          const v = categoryOf(set.category);
          if (v !== p.category) [next.category, prev.category] = [v, p.category];
        }
        if (set.archived !== undefined) {
          if (typeof set.archived !== 'boolean') fail('VALIDATION', 'archived must be true or false', 'archived');
          if (set.archived !== (p.archived === 1)) [next.archived, prev.archived] = [set.archived, p.archived === 1];
        }
        // openingStockMilli is ignored: stock changes go through adjustStock.
        if (Object.keys(next).length > 0) b.add('product.update', { productId: p.id, set: next, prev });
        return { productId: p.id };
      }),

    adjustStock: (input: StockAdjustInput) =>
      write((b, t) => {
        const p = requireProduct(db, input.productId);
        const reason = parse(StockReason, input.reason, 'reason', 'Choose a reason');
        const current = p.stock_milli;
        let delta: number;
        if (input.mode === 'count') delta = milliOf(input.valueMilli, 'valueMilli') - current;
        else if (input.mode === 'delta') delta = parse(Int, input.valueMilli, 'valueMilli', 'Enter a quantity');
        else fail('VALIDATION', 'mode must be delta or count', 'mode');
        if (delta === 0) fail('VALIDATION', 'Stock is unchanged', 'valueMilli');
        if (Math.abs(delta) > LIMITS.maxQtyMilli) fail('VALIDATION', 'The change is too large', 'valueMilli');
        const note = noteOf(input.note);
        const moveId = uuidv7(t);
        b.add('stock.adjust', { moveId, productId: p.id, deltaMilli: delta, reason, expectedStockMilli: current, note });
        return { moveId };
      }),

    resolveConflict: (input: ResolveConflictInput) =>
      write((b, t) => {
        const row = db.get<{ id: string; kind: string; detail: string }>('SELECT id, kind, detail FROM conflicts WHERE id = ?', [input.conflictId]);
        if (!row) fail('NOT_FOUND', 'Conflict not found', 'conflictId');
        if (db.get('SELECT 1 AS x FROM resolutions WHERE conflict_id = ?', [row.id])) fail('NOT_ALLOWED', 'This conflict is already resolved', 'conflictId');
        const action = parse(z.enum(['accept', 'apply_alternative', 'dismiss']), input.action, 'action', 'Choose an action') as ConflictAction;
        const note = noteOf(input.note);
        if (action === 'apply_alternative') alternative(b, t, row.kind, JSON.parse(row.detail) as unknown);
        b.add('conflict.resolve', { conflictId: row.id, action, note });
        return { opIds: b.ops.map((o) => o.opId) };
      }),

    updateSettings: (set: SettingsInput) =>
      write((b) => {
        const cur = getSettings(db);
        const next: PayloadOf<'settings.update'>['set'] = {};
        const prev: PayloadOf<'settings.update'>['prev'] = {};
        if (set.shopName !== undefined) {
          const v = nameOf(set.shopName, 'shopName');
          if (v !== cur.shopName) [next.shopName, prev.shopName] = [v, cur.shopName];
        }
        if (set.ownerPhone !== undefined) {
          const v = phoneOf(set.ownerPhone, 'ownerPhone');
          if (v !== cur.ownerPhone) [next.ownerPhone, prev.ownerPhone] = [v, cur.ownerPhone];
        }
        if (set.upiId !== undefined) {
          const v = upiOf(set.upiId);
          if (v !== cur.upiId) [next.upiId, prev.upiId] = [v, cur.upiId];
        }
        if (set.lowStockDefaultMilli !== undefined) {
          const v = milliOf(set.lowStockDefaultMilli, 'lowStockDefaultMilli');
          if (v !== cur.lowStockDefaultMilli) [next.lowStockDefaultMilli, prev.lowStockDefaultMilli] = [v, cur.lowStockDefaultMilli];
        }
        if (set.reminderFooter !== undefined) {
          const v = noteOf(set.reminderFooter, 'reminderFooter');
          if (v !== cur.reminderFooter) [next.reminderFooter, prev.reminderFooter] = [v, cur.reminderFooter];
        }
        if (Object.keys(next).length > 0) b.add('settings.update', { set: next, prev });
        return { ok: true as const };
      }),
  };

  /** The ops behind "apply_alternative" for each conflict kind (labels in fold/conflicts.ts buildConflictView). */
  function alternative(b: Builder, t: number, kind: string, detail: unknown): void {
    switch (kind) {
      case 'field': {
        const d = detail as FieldConflictDetail;
        const value = d.loser.value as never;
        if (d.entity === 'customer') {
          const c = customerRow(db, d.entityId) ?? fail('NOT_FOUND', 'Customer not found', 'conflictId');
          const current = currentCustomerField(c, d.field);
          if (current !== value) b.add('customer.update', { customerId: c.id, set: { [d.field]: value }, prev: { [d.field]: current } });
        } else if (d.entity === 'product') {
          const p = productRow(db, d.entityId) ?? fail('NOT_FOUND', 'Product not found', 'conflictId');
          const current = currentProductField(p, d.field);
          if (current !== value) b.add('product.update', { productId: p.id, set: { [d.field]: value }, prev: { [d.field]: current } });
        } else {
          const current = (getSettings(db) as Record<string, unknown>)[d.field] as never;
          if (current !== value) b.add('settings.update', { set: { [d.field]: value }, prev: { [d.field]: current } });
        }
        return;
      }
      case 'stale_adjustment': {
        const d = detail as StaleAdjustmentDetail;
        const e = entryRow(db, d.entryId) ?? fail('NOT_FOUND', 'Entry not found', 'conflictId');
        const c = requireCustomer(db, e.customer_id);
        const target = d.adjustment.targetBalancePaise;
        const delta = target - c.balance_paise;
        if (delta === 0) return;
        if (Math.abs(delta) > LIMITS.maxAmountPaise) fail('VALIDATION', 'The change is too large', 'conflictId');
        b.add('balance.adjust', { entryId: uuidv7(t), customerId: c.id, deltaPaise: delta, expectedBalancePaise: c.balance_paise, targetBalancePaise: target, reason: 'Balance set as entered' });
        return;
      }
      case 'void_vs_correct': {
        const d = detail as VoidVsCorrectDetail;
        const e = d.corrected ? entryRow(db, d.corrected.entryId) : undefined;
        if (!e) fail('VALIDATION', 'Nothing to restore', 'conflictId');
        const c = requireCustomer(db, e.customer_id, { walkin: true });
        if (e.kind === 'sale') {
          const lines = linesOf(db, e.id);
          const total = lines.reduce((s, l) => s + l.lineTotalPaise, 0);
          saleOps(b, t, c, lines, total, e.note, c.id === WALKIN_CUSTOMER_ID ? total : 0, 'cash');
        } else if (e.kind === 'payment') {
          b.add('payment.create', { amountPaise: -e.amount_paise, method: e.method ?? 'cash', note: e.note, entryId: uuidv7(t), customerId: c.id, balanceBeforePaise: c.balance_paise });
        }
        return;
      }
      case 'competing_correction': {
        const d = detail as CompetingCorrectionDetail;
        const other = entryRow(db, d.other.entryId) ?? fail('NOT_FOUND', 'Entry not found', 'conflictId');
        const live = db.get<EntryRow>(`SELECT ${ENTRY_COLS} FROM entries WHERE root_id = ? AND status = 'active' ORDER BY hlc DESC LIMIT 1`, [other.root_id]);
        if (!live) fail('VALIDATION', 'This entry is voided: nothing to replace', 'conflictId');
        requireCustomer(db, live.customer_id, { walkin: true });
        const reason = 'Use other correction';
        if (other.kind === 'sale') {
          const lines = linesOf(db, other.id);
          const total = lines.reduce((s, l) => s + l.lineTotalPaise, 0);
          b.add('entry.correct', { targetEntryId: live.id, customerId: live.customer_id, reason, replacement: { kind: 'sale', entryId: uuidv7(t), lines, totalPaise: total, note: other.note } });
        } else {
          b.add('entry.correct', {
            targetEntryId: live.id,
            customerId: live.customer_id,
            reason,
            replacement: { kind: 'payment', entryId: uuidv7(t), amountPaise: -other.amount_paise, method: other.method ?? 'cash', note: other.note },
          });
        }
        return;
      }
      case 'duplicate_payment': {
        const d = detail as DuplicatePaymentDetail;
        const e = entryRow(db, d.second.entryId);
        if (e && e.status === 'active') b.add('entry.void', { targetEntryId: e.id, customerId: e.customer_id, reason: 'Duplicate payment' });
        return;
      }
      case 'duplicate_customer': {
        const d = detail as DuplicateCustomerDetail;
        const [first, second] = d.customers;
        const a = customerRow(db, first.customerId) ?? fail('NOT_FOUND', 'Customer not found', 'conflictId');
        const c = customerRow(db, second.customerId) ?? fail('NOT_FOUND', 'Customer not found', 'conflictId');
        if ((a.merged_into_id ?? a.id) !== (c.merged_into_id ?? c.id)) b.add('customer.merge', { sourceId: c.id, targetId: a.id });
        return;
      }
      case 'archived_with_balance': {
        const d = detail as ArchivedWithBalanceDetail;
        const c = customerRow(db, d.customerId) ?? fail('NOT_FOUND', 'Customer not found', 'conflictId');
        if (c.archived === 1) b.add('customer.update', { customerId: c.id, set: { archived: false }, prev: { archived: true } });
        return;
      }
      default:
        fail('VALIDATION', 'This conflict has no other option. Record a restock to fix the stock.', 'action');
    }
  }
}

function currentCustomerField(c: CustomerRow, field: string): never {
  const map: Record<string, unknown> = { name: c.name, phone: c.phone, note: c.note, creditLimitPaise: c.credit_limit_paise, archived: c.archived === 1 };
  if (!(field in map)) fail('VALIDATION', `Unknown field ${field}`, 'conflictId');
  return map[field] as never;
}

function currentProductField(p: ProductRow, field: string): never {
  const map: Record<string, unknown> = {
    name: p.name,
    unit: p.unit,
    pricePaise: p.price_paise,
    lowStockMilli: p.low_stock_milli,
    category: p.category,
    archived: p.archived === 1,
  };
  if (!(field in map)) fail('VALIDATION', `Unknown field ${field}`, 'conflictId');
  return map[field] as never;
}
