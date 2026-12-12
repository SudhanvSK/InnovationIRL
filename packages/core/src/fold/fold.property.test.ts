// Property tests for the fold (plan.md 14.2). For each seed: 3 devices make ~40 random ops each with random offline
// windows, lost acks, partial syncs and a few invalid ops; a sequencing server assigns seqs in push order. Then:
// - every device folds to the same state as the server (checksum and full state);
// - shuffled and duplicated replays of the op set fold to the identical state;
// - invariants: balance = sum of active entries (group sum on a merge representative); stock = opening + adjustments
//   - active sale lines; a correction target has at most one active replacement; no chain is both active and voided;
// - per-aggregate folds (what the device projector uses) match foldShop;
// - concurrent() (knownSeq/serverSeq only) equals the ground truth "neither device had seen the other op".
// Default 1,000 seeds; FOLD_PROPERTY_SEEDS=20000 for a long run, FOLD_PROPERTY_SEED_START=<n> to replay one seed.
import { describe, expect, it } from 'vitest';
import type { SeqOp } from '../model/ops';
import { WALKIN_CUSTOMER_ID } from '../model/primitives';
import type { ConflictAction, ConflictKind } from '../model/views';
import { concurrent } from './canonical';
import { stateChecksum } from './checksum';
import { foldShop } from './foldShop';
import { foldCustomerLedger, ledgerCustomerId } from './ledger';
import { activeSaleLines, foldProduct, productIdOf } from './products';
import { prng, shuffle, SimWorld, type SimDevice } from './testkit';
import type { ShopState } from './types';

const SEEDS = Number(process.env.FOLD_PROPERTY_SEEDS ?? 1000);
const START = Number(process.env.FOLD_PROPERTY_SEED_START ?? 1);
const CHUNK = 100;
const OPS_PER_DEVICE = 40;

const NAMES = ['Ramesh K', 'ramesh k', 'Lakshmi', 'Anita', 'Suresh', 'Meena', 'Kiran', 'Farah'];
const PHONES = ['9000000001', '9000000002', '9000000003', '9000000004', '9000000005'];
const AMOUNTS = [5000, 10_000, 50_000];
const PRODUCTS = ['Rice', 'Dal', 'Oil', 'Sugar', 'Tea'];
const PRICES = [1000, 2500, 4000];
const ACTIONS: ConflictAction[] = ['accept', 'apply_alternative', 'dismiss'];

type Entry = { id: string; customerId: string; kind: 'sale' | 'payment' | 'adjustment' };

/** What one device knows, rebuilt incrementally from its local op records. */
class Agent {
  private scanned = 0;
  readonly customers: string[] = [];
  readonly products: string[] = [];
  readonly entries: Entry[] = [];
  constructor(readonly d: SimDevice) {}

  refresh(): void {
    const recs = this.d.records;
    for (; this.scanned < recs.length; this.scanned++) {
      const op = recs[this.scanned]!.op;
      switch (op.type) {
        case 'customer.create':
          this.customers.push(op.payload.customerId);
          break;
        case 'product.create':
          this.products.push(op.payload.productId);
          break;
        case 'sale.create':
          this.entries.push({ id: op.payload.entryId, customerId: op.payload.customerId, kind: 'sale' });
          break;
        case 'payment.create':
          this.entries.push({ id: op.payload.entryId, customerId: op.payload.customerId, kind: 'payment' });
          break;
        case 'balance.adjust':
          this.entries.push({ id: op.payload.entryId, customerId: op.payload.customerId, kind: 'adjustment' });
          break;
        case 'entry.correct':
          this.entries.push({ id: op.payload.replacement.entryId, customerId: op.payload.customerId, kind: op.payload.replacement.kind });
          break;
        default:
          break;
      }
    }
  }
}

const WEIGHTS: [string, number][] = [
  ['customer.create', 8],
  ['customer.update', 10],
  ['customer.merge', 2],
  ['product.create', 5],
  ['product.update', 5],
  ['sale.create', 18],
  ['payment.create', 12],
  ['balance.adjust', 5],
  ['entry.void', 6],
  ['entry.correct', 7],
  ['stock.adjust', 5],
  ['conflict.resolve', 4],
  ['settings.update', 4],
  ['invalid', 2],
];
const TOTAL_WEIGHT = WEIGHTS.reduce((s, [, n]) => s + n, 0);

function genOp(a: Agent, rnd: () => number): void {
  a.refresh();
  const d = a.d;
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;
  const maybe = <T>(x: T, pNull = 0.3): T | null => (rnd() < pNull ? null : x);
  let r = rnd() * TOTAL_WEIGHT;
  let type = 'customer.create';
  for (const [t, n] of WEIGHTS) {
    if (r < n) {
      type = t;
      break;
    }
    r -= n;
  }
  const lines = () => {
    const n = 1 + Math.floor(rnd() * 2);
    const ps = shuffle(a.products, rnd).slice(0, n);
    return ps.map((productId) => ({ productId, qtyMilli: pick([1000, 2000]) }));
  };
  switch (type) {
    case 'customer.update': {
      if (a.customers.length === 0) return void d.customer(pick(NAMES), maybe(pick(PHONES)));
      const set: Record<string, unknown> = {};
      const fields = shuffle(['name', 'phone', 'note', 'creditLimitPaise', 'archived'], rnd).slice(0, 1 + Math.floor(rnd() * 2));
      for (const f of fields) {
        if (f === 'name') set.name = pick(NAMES);
        if (f === 'phone') set.phone = maybe(pick(PHONES));
        if (f === 'note') set.note = maybe(pick(['pays friday', 'old customer']));
        if (f === 'creditLimitPaise') set.creditLimitPaise = maybe(pick([100_000, 200_000]));
        if (f === 'archived') set.archived = rnd() < 0.5;
      }
      return void d.updateCustomer(pick(a.customers), set);
    }
    case 'customer.merge': {
      if (a.customers.length < 2) return void d.customer(pick(NAMES), maybe(pick(PHONES)));
      const [x, y] = shuffle(a.customers, rnd);
      return void d.merge(x!, y!);
    }
    case 'product.create':
      return void d.product(pick(PRODUCTS), pick(PRICES), pick([0, 1000, 2000, 5000]));
    case 'product.update': {
      if (a.products.length === 0) return void d.product(pick(PRODUCTS), pick(PRICES), pick([0, 1000, 2000]));
      const f = pick(['name', 'pricePaise', 'lowStockMilli', 'category', 'archived']);
      const set: Record<string, unknown> =
        f === 'name' ? { name: pick(PRODUCTS) } : f === 'pricePaise' ? { pricePaise: pick(PRICES) } : f === 'lowStockMilli' ? { lowStockMilli: pick([0, 1000]) } : f === 'category' ? { category: maybe(pick(['grocery', 'oil'])) } : { archived: rnd() < 0.5 };
      return void d.updateProduct(pick(a.products), set);
    }
    case 'sale.create': {
      if (a.products.length === 0) return void d.product(pick(PRODUCTS), pick(PRICES), pick([0, 1000, 2000]));
      const walkin = a.customers.length === 0 || rnd() < 0.25;
      const customerId = walkin ? WALKIN_CUSTOMER_ID : pick(a.customers);
      const entryId = d.sale(customerId, lines());
      if (walkin) {
        // A cash sale is a sale plus a payment of the same amount (plan.md 7.2).
        const op = d.records[d.records.length - 1]!.op;
        if (op.type === 'sale.create') d.payment(WALKIN_CUSTOMER_ID, op.payload.totalPaise);
        void entryId;
      }
      return;
    }
    case 'payment.create':
      if (a.customers.length === 0) return void d.customer(pick(NAMES), maybe(pick(PHONES)));
      return void d.payment(pick(a.customers), pick(AMOUNTS), pick(['cash', 'upi'] as const));
    case 'balance.adjust': {
      if (a.customers.length === 0) return void d.customer(pick(NAMES), maybe(pick(PHONES)));
      const expected = pick([0, 10_000, 50_000]);
      return void d.adjust(pick(a.customers), expected, expected + pick([-5000, 5000, 20_000]));
    }
    case 'entry.void': {
      if (a.entries.length === 0) return void d.customer(pick(NAMES), maybe(pick(PHONES)));
      const e = pick(a.entries);
      d.world.entryCustomer.set(e.id, e.customerId);
      return void d.void(e.id);
    }
    case 'entry.correct': {
      const targets = a.entries.filter((e) => e.kind !== 'adjustment');
      if (targets.length === 0 || a.products.length === 0) return void d.product(pick(PRODUCTS), pick(PRICES), pick([0, 1000]));
      const e = pick(targets);
      d.world.entryCustomer.set(e.id, e.customerId);
      return void (e.kind === 'sale' ? d.correctSale(e.id, lines()) : d.correctPayment(e.id, pick(AMOUNTS)));
    }
    case 'stock.adjust':
      if (a.products.length === 0) return void d.product(pick(PRODUCTS), pick(PRICES), 0);
      return void d.stock(pick(a.products), pick([-1000, 1000, 3000]), pick(['restock', 'damage', 'count'] as const));
    case 'conflict.resolve': {
      const pays = a.entries.filter((e) => e.kind === 'payment');
      const adjs = a.entries.filter((e) => e.kind === 'adjustment');
      const sales = a.entries.filter((e) => e.kind === 'sale');
      const ids: string[] = [];
      if (adjs.length > 0) ids.push(`stale_adjustment:${pick(adjs).id}`);
      if (pays.length > 1) {
        const [x, y] = shuffle(pays, rnd);
        ids.push(`duplicate_payment:${x!.id < y!.id ? x!.id : y!.id}:${x!.id < y!.id ? y!.id : x!.id}`);
      }
      if (sales.length > 0 && a.products.length > 0) ids.push(`oversell:${pick(a.products)}:${pick(sales).id}`);
      if (a.customers.length > 1) {
        const [x, y] = shuffle(a.customers, rnd);
        ids.push(`duplicate_customer:${x! < y! ? x : y}:${x! < y! ? y : x}`);
      }
      if (ids.length === 0) return void d.settings({ shopName: pick(['Shop A', 'Shop B']) });
      return void d.resolve(pick(ids), pick(ACTIONS));
    }
    case 'settings.update': {
      const f = pick(['shopName', 'upiId', 'lowStockDefaultMilli', 'ownerPhone']);
      const set: Record<string, unknown> =
        f === 'shopName' ? { shopName: pick(['Shop A', 'Shop B']) } : f === 'upiId' ? { upiId: maybe(pick(['shop@upi', 'other@okaxis'])) } : f === 'lowStockDefaultMilli' ? { lowStockDefaultMilli: pick([1000, 2000]) } : { ownerPhone: maybe(pick(PHONES)) };
      return void d.settings(set);
    }
    case 'invalid': {
      // Ops the server must reject: a void of an entry that does not exist, or a sale of a product that does not exist
      // (its later void or correction is then rejected too: plan.md 6.3 rule 4).
      const customerId = a.customers.length > 0 ? pick(a.customers) : WALKIN_CUSTOMER_ID;
      if (rnd() < 0.5) {
        const ghost = d.world.id();
        d.world.entryCustomer.set(ghost, customerId);
        return void d.void(ghost);
      }
      return void d.sale(customerId, [{ productId: d.world.id(), qtyMilli: 1000, unitPricePaise: 1000 }]);
    }
    default:
      return void d.customer(pick(NAMES), maybe(pick(PHONES)));
  }
}

function simulate(seed: number): { w: SimWorld; devs: SimDevice[] } {
  const rnd = prng(seed);
  const w = new SimWorld({ rnd: prng(seed ^ 0x5bd1e995), trackSeen: true });
  const skew = () => (rnd() < 0.3 ? Math.floor((rnd() * 2 - 1) * 6 * 3_600_000) : 0);
  const devs = ['dpropdev0a', 'dpropdev0b', 'dpropdev0c'].map((id) => w.device(id, skew()));
  const agents = devs.map((d) => new Agent(d));
  const online = [true, true, true];
  const left = [OPS_PER_DEVICE, OPS_PER_DEVICE, OPS_PER_DEVICE];
  while (left.some((n) => n > 0)) {
    w.advance(1 + Math.floor(rnd() * 30_000));
    const i = Math.floor(rnd() * 3);
    const d = devs[i]!;
    const roll = rnd();
    if (roll < 0.06) online[i] = !online[i];
    else if (roll < 0.22) {
      if (!online[i]) continue;
      const k = rnd();
      if (k < 0.1) d.push({ dropAck: true });
      else if (k < 0.2) d.push();
      else if (k < 0.3) d.pull();
      else d.sync({ dropAck: k > 0.95 });
    } else if (left[i]! > 0) {
      genOp(agents[i]!, rnd);
      left[i]! -= 1;
    }
  }
  for (let round = 0; round < 2; round++) for (const d of devs) d.sync();
  return { w, devs };
}

/** Whole state as text (maps are sorted by id), stricter than the checksum. */
function fullText(s: ShopState): string {
  return JSON.stringify([
    [...s.customers],
    [...s.products],
    [...s.entries],
    [...s.conflicts],
    [...s.resolutions],
    [...s.settings],
    [...s.balances],
    [...s.stock],
  ]);
}

function check(cond: boolean, msg: () => string): void {
  if (!cond) throw new Error(msg());
}

function checkInvariants(s: ShopState, ops: readonly SeqOp[]): void {
  // Balance: sum of active entries; a merge representative holds the sum over its group.
  const own = new Map<string, number>();
  for (const e of s.entries.values()) if (e.status === 'active') own.set(e.customerId, (own.get(e.customerId) ?? 0) + e.amountPaise);
  const groups = new Map<string, string[]>();
  for (const c of s.customers.values()) {
    const rep = c.mergedIntoId ?? c.id;
    groups.set(rep, [...(groups.get(rep) ?? []), c.id]);
  }
  for (const [rep, members] of groups) {
    check(s.customers.get(rep)?.mergedIntoId === null, () => `representative ${rep} is itself merged`);
    const expected = members.reduce((sum, m) => sum + (own.get(m) ?? 0), 0);
    check(s.balances.get(rep) === expected, () => `balance of ${rep}: ${s.balances.get(rep)} != ${expected}`);
    for (const m of members) if (m !== rep) check(s.balances.get(m) === (own.get(m) ?? 0), () => `member balance ${m}`);
  }
  // Stock: opening + adjustments - active sale lines.
  const expectedStock = new Map<string, number>();
  for (const op of ops) {
    if (op.type === 'product.create') expectedStock.set(op.payload.productId, (expectedStock.get(op.payload.productId) ?? 0) + op.payload.openingStockMilli);
    if (op.type === 'stock.adjust') expectedStock.set(op.payload.productId, (expectedStock.get(op.payload.productId) ?? 0) + op.payload.deltaMilli);
  }
  const lines = new Map<string, number>();
  for (const e of s.entries.values()) {
    if (e.kind !== 'sale' || e.status !== 'active') continue;
    for (const l of e.lines) {
      expectedStock.set(l.productId, (expectedStock.get(l.productId) ?? 0) - l.qtyMilli);
      lines.set(l.productId, (lines.get(l.productId) ?? 0) + 1);
    }
  }
  for (const [id, p] of s.products) {
    check(s.stock.get(id) === expectedStock.get(id) && p.stockMilli === expectedStock.get(id), () => `stock of ${id}: ${s.stock.get(id)} != ${expectedStock.get(id)}`);
    check(p.soldCount === (lines.get(id) ?? 0), () => `soldCount of ${id}`);
  }
  // Corrections: at most one active replacement per target; a chain is never both active and voided.
  const activeRepl = new Map<string, number>();
  const chains = new Map<string, { active: number; voided: number }>();
  for (const e of s.entries.values()) {
    if (e.replacesId && e.status === 'active') activeRepl.set(e.replacesId, (activeRepl.get(e.replacesId) ?? 0) + 1);
    const c = chains.get(e.rootId) ?? { active: 0, voided: 0 };
    if (e.status === 'active') c.active += 1;
    if (e.status === 'voided' || e.status === 'conflict_voided') c.voided += 1;
    chains.set(e.rootId, c);
  }
  for (const [t, n] of activeRepl) check(n <= 1, () => `entry ${t} has ${n} active replacements`);
  for (const [root, c] of chains) check(c.active <= 1 && !(c.active > 0 && c.voided > 0), () => `chain ${root}: active ${c.active}, voided ${c.voided}`);
}

/** The device projector refolds one customer / one product with the per-aggregate functions: they must match foldShop. */
function checkAggregates(s: ShopState, ops: readonly SeqOp[], rnd: () => number): void {
  const byCustomer = new Map<string, SeqOp[]>();
  const byProduct = new Map<string, SeqOp[]>();
  for (const op of ops) {
    const c = ledgerCustomerId(op);
    if (c) byCustomer.set(c, [...(byCustomer.get(c) ?? []), op]);
    const p = productIdOf(op);
    if (p) byProduct.set(p, [...(byProduct.get(p) ?? []), op]);
  }
  for (const [c, list] of byCustomer) {
    const r = foldCustomerLedger(shuffle(list, rnd));
    const fromShop = [...s.entries.values()].filter((e) => e.customerId === c);
    check(JSON.stringify(r.entries) === JSON.stringify(fromShop), () => `ledger entries of ${c} differ`);
    const repMembers = [...s.customers.values()].filter((x) => x.mergedIntoId === c).length;
    if (repMembers === 0) check(r.balancePaise === (s.balances.get(c) ?? 0), () => `ledger balance of ${c}`);
    for (const k of r.conflicts) check(s.conflicts.has(k.id), () => `ledger conflict ${k.id} missing in foldShop`);
  }
  const lines = activeSaleLines(s.entries.values());
  for (const [p, list] of byProduct) {
    const r = foldProduct(shuffle(list, rnd), lines.get(p) ?? []);
    check(JSON.stringify(r.product) === JSON.stringify(s.products.get(p) ?? null), () => `product ${p} differs`);
    for (const k of r.conflicts) check(s.conflicts.has(k.id), () => `product conflict ${k.id} missing in foldShop`);
  }
}

/** concurrent() must equal "neither author had the other op when creating its own" (plan.md 6.1). */
function checkConcurrencyTruth(devs: readonly SimDevice[], ops: readonly SeqOp[]): void {
  const seen = new Map<string, ReadonlySet<string>>();
  for (const d of devs) for (const [opId, set] of d.seenAt) seen.set(opId, set);
  for (let i = 0; i < ops.length; i++) {
    for (let j = i + 1; j < ops.length; j++) {
      const x = ops[i]!;
      const y = ops[j]!;
      const truth = x.deviceId !== y.deviceId && !seen.get(x.opId)!.has(y.opId) && !seen.get(y.opId)!.has(x.opId);
      check(concurrent(x, y) === truth, () => `concurrent(${x.opId}, ${y.opId}) = ${!truth}, truth ${truth}`);
    }
  }
}

const kindsSeen = new Map<ConflictKind, number>();
let totalOps = 0;
let totalRejected = 0;
let seedsRun = 0;

function runSeed(seed: number): void {
  const { w, devs } = simulate(seed);
  const rnd = prng(seed * 7919 + 1);
  const ops = w.serverOps();
  const s = foldShop(ops);
  const sum = stateChecksum(s);
  const full = fullText(s);
  for (const d of devs) {
    check(d.pending().length === 0, () => `${d.id} still has pending ops`);
    const ds = d.fold();
    check(stateChecksum(ds) === sum && fullText(ds) === full, () => `${d.id} did not converge with the server`);
    for (const r of d.rejected()) check(r.code === 'UNKNOWN_REFERENCE', () => `unexpected rejection ${r.code} for ${r.op.type}`);
    totalRejected += d.rejected().length;
  }
  const shuffled = foldShop(shuffle(ops, rnd));
  check(stateChecksum(shuffled) === sum && fullText(shuffled) === full, () => 'shuffled replay differs');
  const dups = [...ops, ...ops.filter(() => rnd() < 0.3), ...ops.filter(() => rnd() < 0.1).map((o) => ({ ...o, serverSeq: null }) as SeqOp)];
  const duplicated = foldShop(shuffle(dups, rnd));
  check(stateChecksum(duplicated) === sum && fullText(duplicated) === full, () => 'duplicated replay differs');
  checkInvariants(s, ops);
  checkAggregates(s, ops, rnd);
  if (seed % 4 === 0) checkConcurrencyTruth(devs, ops);
  for (const c of s.conflicts.values()) kindsSeen.set(c.kind, (kindsSeen.get(c.kind) ?? 0) + 1);
  totalOps += ops.length;
  seedsRun += 1;
}

describe(`fold properties (${SEEDS} seeds from ${START})`, () => {
  for (let from = START; from < START + SEEDS; from += CHUNK) {
    const to = Math.min(START + SEEDS, from + CHUNK) - 1;
    it(`seeds ${from} to ${to}: convergence, shuffle and duplicate invariance, invariants`, { timeout: 120_000 }, () => {
      for (let seed = from; seed <= to; seed++) {
        try {
          runSeed(seed);
        } catch (e) {
          throw new Error(`seed ${seed}: ${(e as Error).message}`);
        }
      }
    });
  }

  it.skipIf(SEEDS < 200)('the generator exercises every conflict kind and some rejections', () => {
    const all: ConflictKind[] = ['field', 'stale_adjustment', 'void_vs_correct', 'competing_correction', 'duplicate_payment', 'duplicate_customer', 'oversell', 'archived_with_balance'];
    if (process.env.FOLD_PROPERTY_STATS) console.log({ seedsRun, avgOps: totalOps / seedsRun, totalRejected, kindsSeen: Object.fromEntries(kindsSeen) });
    for (const k of all) expect(kindsSeen.get(k) ?? 0, `conflict kind ${k}`).toBeGreaterThan(0);
    expect(totalRejected).toBeGreaterThan(0);
    expect(totalOps / seedsRun).toBeGreaterThan(100);
  });
});
