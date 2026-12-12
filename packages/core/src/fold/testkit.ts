// Test support for fold tests (not part of the public API): a deterministic in-memory shop with a sequencing server and
// devices that make ops offline, push and pull, exactly as plan.md 6.1-6.4 describe. No wall clock, no Math.random.
import { formatHlc, receive, tick, type HlcState } from '../lib/hlc';
import { lineTotalOf } from '../lib/money';
import type { OpResult } from '../model/api';
import type { OpType, PayloadOf, SeqOp } from '../model/ops';
import type { PayMethod, StockReason, Unit } from '../model/primitives';
import type { ConflictAction } from '../model/views';
import { addToKnown, emptyKnownSets, validateRawOpForServer } from '../validate/validateOp';
import { foldShop } from './foldShop';
import type { ShopState } from './types';

const HEX = '0123456789abcdef';

/** mulberry32: deterministic numbers in [0, 1) (same as @khata/core/testing seededRandom, without node imports). */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates shuffle into a new array. */
export function shuffle<T>(xs: readonly T[], rnd: () => number): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Sequential UUIDv7-shaped id: testId(1) < testId(2) < ... */
export function testId(n: number): string {
  const h = n.toString(16);
  return `${h.padStart(8, '0').slice(-8)}-0000-7000-8000-${h.padStart(12, '0').slice(-12)}`;
}

/** Random UUIDv7-shaped id from a seeded PRNG. */
export function randomId(rnd: () => number): string {
  const h = (k: number) => {
    let s = '';
    for (let i = 0; i < k; i++) s += HEX[Math.floor(rnd() * 16)];
    return s;
  };
  return `${h(8)}-${h(4)}-7${h(3)}-${'89ab'[Math.floor(rnd() * 4)]}${h(3)}-${h(12)}`;
}

function stripSeq(op: SeqOp): Record<string, unknown> {
  const { serverSeq, ...rest } = op;
  void serverSeq;
  return rest;
}

export class SimServer {
  readonly log: SeqOp[] = [];
  readonly receipts = new Map<string, OpResult>();
  readonly known = emptyKnownSets();

  get maxSeq(): number {
    return this.log.length;
  }

  /** plan.md 6.3: op by op, receipt lookup, validation, insert. */
  push(authDeviceId: string, ops: readonly SeqOp[]): OpResult[] {
    return ops.map((op) => {
      const prior = this.receipts.get(op.opId);
      if (prior) return prior.status === 'rejected' ? prior : { ...prior, status: 'duplicate' as const };
      const v = validateRawOpForServer(stripSeq(op), this.known, { authDeviceId, maxSeq: this.maxSeq });
      let res: OpResult;
      if (!v.ok) {
        res = { opId: op.opId, status: 'rejected', serverSeq: null, error: { code: v.code, message: v.message } };
      } else {
        const serverSeq = this.log.length + 1;
        this.log.push({ ...v.op, serverSeq } as SeqOp);
        addToKnown(this.known, v.op);
        res = { opId: op.opId, status: 'applied', serverSeq, error: null };
      }
      this.receipts.set(op.opId, res);
      return res;
    });
  }

  pull(after: number): SeqOp[] {
    return this.log.slice(after);
  }
}

export type LocalRecord = { op: SeqOp; status: 'pending' | 'acked' | 'rejected'; code: string | null };
type ProductInfo = { name: string; unit: Unit; pricePaise: number };

export class SimWorld {
  now: number;
  readonly server = new SimServer();
  readonly devices: SimDevice[] = [];
  /** Catalog and entry owners, for the convenience builders. */
  readonly products = new Map<string, ProductInfo>();
  readonly entryCustomer = new Map<string, string>();
  readonly entryKind = new Map<string, 'sale' | 'payment' | 'adjustment'>();
  private counter = 0;

  constructor(
    readonly opts: { startMs?: number; rnd?: () => number; trackSeen?: boolean } = {},
  ) {
    this.now = opts.startMs ?? 1_765_500_000_000;
  }

  id(): string {
    this.counter += 1;
    return this.opts.rnd ? randomId(this.opts.rnd) : testId(this.counter);
  }

  advance(ms: number): void {
    this.now += ms;
  }

  device(id: string, skewMs = 0): SimDevice {
    const d = new SimDevice(this, id, skewMs);
    this.devices.push(d);
    return d;
  }

  serverOps(): SeqOp[] {
    return [...this.server.log];
  }

  serverState(): ShopState {
    return foldShop(this.server.log);
  }
}

export class SimDevice {
  private clock: HlcState = { pt: 0, c: 0 };
  cursor = 0;
  readonly records: LocalRecord[] = [];
  private readonly byId = new Map<string, LocalRecord>();
  /** Ground truth for concurrency: op ids this device had when it created each of its ops. */
  readonly seenAt = new Map<string, ReadonlySet<string>>();

  constructor(
    readonly world: SimWorld,
    readonly id: string,
    public skewMs: number,
  ) {}

  now(): number {
    return this.world.now + this.skewMs;
  }

  lastHlc(): string {
    return formatHlc(this.clock.pt, this.clock.c, this.id);
  }

  make<T extends OpType>(type: T, payload: PayloadOf<T>): SeqOp {
    this.world.advance(1);
    const now = this.now();
    this.clock = tick(this.clock, now);
    const op = {
      opId: this.world.id(),
      deviceId: this.id,
      hlc: formatHlc(this.clock.pt, this.clock.c, this.id),
      wallTime: Math.max(0, now),
      knownSeq: this.cursor,
      v: 1,
      type,
      payload,
      serverSeq: null,
    } as SeqOp;
    if (this.world.opts.trackSeen) this.seenAt.set(op.opId, new Set(this.byId.keys()));
    const rec: LocalRecord = { op, status: 'pending', code: null };
    this.records.push(rec);
    this.byId.set(op.opId, rec);
    return op;
  }

  pending(): SeqOp[] {
    return this.records.filter((r) => r.status === 'pending').map((r) => r.op);
  }

  /** Push pending ops; with dropAck the server applies them but this device never learns the result. */
  push(opts: { dropAck?: boolean } = {}): OpResult[] {
    const pending = this.pending();
    if (pending.length === 0) return [];
    const results = this.world.server.push(this.id, pending);
    if (opts.dropAck) return results;
    for (const r of results) {
      const rec = this.byId.get(r.opId);
      if (!rec) continue;
      if (r.status === 'rejected') {
        rec.status = 'rejected';
        rec.code = r.error?.code ?? null;
      } else {
        rec.status = 'acked';
        rec.op = { ...rec.op, serverSeq: r.serverSeq };
      }
    }
    return results;
  }

  /** Pull everything after the cursor; own ops coming back fill in a lost ack. */
  pull(): number {
    const ops = this.world.server.pull(this.cursor);
    let maxHlc: string | null = null;
    for (const op of ops) {
      const rec = this.byId.get(op.opId);
      if (rec) {
        rec.status = 'acked';
        rec.op = { ...rec.op, serverSeq: op.serverSeq };
      } else {
        const r: LocalRecord = { op, status: 'acked', code: null };
        this.records.push(r);
        this.byId.set(op.opId, r);
      }
      if (maxHlc === null || op.hlc > maxHlc) maxHlc = op.hlc;
      this.cursor = Math.max(this.cursor, op.serverSeq ?? 0);
    }
    if (maxHlc !== null) this.clock = receive(this.clock, maxHlc, this.now());
    return ops.length;
  }

  sync(opts: { dropAck?: boolean } = {}): void {
    this.push(opts);
    this.pull();
  }

  /** Ops the fold sees on this device: everything except rejected ops. */
  ops(): SeqOp[] {
    return this.records.filter((r) => r.status !== 'rejected').map((r) => r.op);
  }

  /** Every local op; rejected ones carry `rejected: true` (foldShop drops them). */
  allOps(): SeqOp[] {
    return this.records.map((r) => (r.status === 'rejected' ? ({ ...r.op, rejected: true } as unknown as SeqOp) : r.op));
  }

  rejected(): { op: SeqOp; code: string | null }[] {
    return this.records.filter((r) => r.status === 'rejected').map((r) => ({ op: r.op, code: r.code }));
  }

  fold(): ShopState {
    return foldShop(this.allOps());
  }

  // ---- convenience builders (return the new entity id) ----

  customer(name: string, phone: string | null = null): string {
    const customerId = this.world.id();
    this.make('customer.create', { customerId, name, phone, note: null, creditLimitPaise: null });
    return customerId;
  }

  updateCustomer(customerId: string, set: PayloadOf<'customer.update'>['set']): SeqOp {
    return this.make('customer.update', { customerId, set, prev: {} });
  }

  merge(sourceId: string, targetId: string): SeqOp {
    return this.make('customer.merge', { sourceId, targetId });
  }

  product(name: string, pricePaise: number, openingStockMilli = 0, unit: Unit = 'pcs'): string {
    const productId = this.world.id();
    this.world.products.set(productId, { name, unit, pricePaise });
    this.make('product.create', { productId, name, unit, pricePaise, lowStockMilli: 0, category: null, openingStockMilli });
    return productId;
  }

  updateProduct(productId: string, set: PayloadOf<'product.update'>['set']): SeqOp {
    return this.make('product.update', { productId, set, prev: {} });
  }

  saleBody(lines: readonly { productId: string; qtyMilli: number; unitPricePaise?: number }[]) {
    const out = lines.map((l) => {
      const p = this.world.products.get(l.productId) ?? { name: 'Item', unit: 'pcs' as Unit, pricePaise: 100 };
      const unitPricePaise = l.unitPricePaise ?? p.pricePaise;
      return { productId: l.productId, name: p.name, unit: p.unit, qtyMilli: l.qtyMilli, unitPricePaise, lineTotalPaise: lineTotalOf(l.qtyMilli, unitPricePaise) };
    });
    return { lines: out, totalPaise: out.reduce((s, l) => s + l.lineTotalPaise, 0), note: null };
  }

  sale(customerId: string, lines: readonly { productId: string; qtyMilli: number; unitPricePaise?: number }[]): string {
    const entryId = this.world.id();
    this.world.entryCustomer.set(entryId, customerId);
    this.world.entryKind.set(entryId, 'sale');
    this.make('sale.create', { ...this.saleBody(lines), entryId, customerId, balanceBeforePaise: 0 });
    return entryId;
  }

  payment(customerId: string, amountPaise: number, method: PayMethod = 'cash'): string {
    const entryId = this.world.id();
    this.world.entryCustomer.set(entryId, customerId);
    this.world.entryKind.set(entryId, 'payment');
    this.make('payment.create', { entryId, customerId, amountPaise, method, note: null, balanceBeforePaise: 0 });
    return entryId;
  }

  adjust(customerId: string, expectedBalancePaise: number, targetBalancePaise: number, reason = 'Fix balance'): string {
    const entryId = this.world.id();
    this.world.entryCustomer.set(entryId, customerId);
    this.world.entryKind.set(entryId, 'adjustment');
    this.make('balance.adjust', { entryId, customerId, deltaPaise: targetBalancePaise - expectedBalancePaise, expectedBalancePaise, targetBalancePaise, reason });
    return entryId;
  }

  void(targetEntryId: string, reason = 'Mistake'): SeqOp {
    const customerId = this.world.entryCustomer.get(targetEntryId) ?? '';
    return this.make('entry.void', { targetEntryId, customerId, reason });
  }

  correctSale(targetEntryId: string, lines: readonly { productId: string; qtyMilli: number; unitPricePaise?: number }[], reason = 'Wrong qty'): string {
    const customerId = this.world.entryCustomer.get(targetEntryId) ?? '';
    const entryId = this.world.id();
    this.world.entryCustomer.set(entryId, customerId);
    this.world.entryKind.set(entryId, 'sale');
    this.make('entry.correct', { targetEntryId, customerId, reason, replacement: { kind: 'sale', entryId, ...this.saleBody(lines) } });
    return entryId;
  }

  correctPayment(targetEntryId: string, amountPaise: number, method: PayMethod = 'cash', reason = 'Wrong amount'): string {
    const customerId = this.world.entryCustomer.get(targetEntryId) ?? '';
    const entryId = this.world.id();
    this.world.entryCustomer.set(entryId, customerId);
    this.world.entryKind.set(entryId, 'payment');
    this.make('entry.correct', { targetEntryId, customerId, reason, replacement: { kind: 'payment', entryId, amountPaise, method, note: null } });
    return entryId;
  }

  stock(productId: string, deltaMilli: number, reason: StockReason = 'restock'): string {
    const moveId = this.world.id();
    this.make('stock.adjust', { moveId, productId, deltaMilli, reason, expectedStockMilli: null, note: null });
    return moveId;
  }

  resolve(conflictId: string, action: ConflictAction = 'accept'): SeqOp {
    return this.make('conflict.resolve', { conflictId, action, note: null });
  }

  settings(set: PayloadOf<'settings.update'>['set']): SeqOp {
    return this.make('settings.update', { set, prev: {} });
  }
}
