// A3 gate: on every device, the incremental SQL projections equal foldShop of that device's op log (integrity reports zero
// mismatches), and after a full sync every device, the server fold and a rebuild agree on one checksum.
// Three engines run random commands offline, push (sometimes losing the ack), and pull in random page sizes.
// More seeds: KHATA_EQ_SEEDS=20 npx vitest run packages/core/src/local/local.equivalence.test.ts
import { afterEach, describe, expect, it } from 'vitest';
import { createTestDb, seededRandom, seededRandomBytes } from '../testing';
import { setRandomSource } from '../lib/ids';
import { foldShop } from '../fold/foldShop';
import { stateChecksum } from '../fold/checksum';
import { WALKIN_CUSTOMER_ID } from '../model/primitives';
import type { PayMethod, StockReason } from '../model/primitives';
import type { ConflictAction } from '../model/views';
import { createLocalEngine, type LocalEngine } from './engine';
import { projectionChecksum } from './integrity';
import { MemoryServer, pullAll, pushAll, syncEveryone } from './testkit';
import type { SqlDb } from './sqlDb';

type Rnd = () => number;
type Db = SqlDb & { close(): void };

const T0 = Date.UTC(2026, 11, 12, 4, 30); // 10:00 IST
const open: Db[] = [];
afterEach(() => {
  for (const db of open.splice(0)) db.close();
  setRandomSource((n) => crypto.getRandomValues(new Uint8Array(n)));
});

const int = (rnd: Rnd, lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
const pick = <T>(rnd: Rnd, xs: readonly T[]): T | undefined => (xs.length ? xs[Math.floor(rnd() * xs.length)] : undefined);
const METHODS: PayMethod[] = ['cash', 'upi', 'other'];
const REASONS: StockReason[] = ['restock', 'count', 'damage', 'return', 'other'];
const ACTIONS: ConflictAction[] = ['accept', 'apply_alternative', 'dismiss'];
const NAMES = ['Ramesh Kumar', 'Lakshmi Devi', 'Abdul Rahman', 'Priya Sharma', 'Suresh Patil', 'Meena Iyer', 'Ramesh K', 'Lakshmi D'];
const ITEMS = ['Rice', 'Atta', 'Sugar', 'Toor Dal', 'Sunflower Oil', 'Tea', 'Soap', 'Biscuits'];

function makeWorld(seed: number) {
  setRandomSource(seededRandomBytes(seed));
  const rnd = seededRandom(seed * 7919 + 1);
  let tick = 0;
  const server = new MemoryServer(() => T0 + tick * 1000);
  const skew = [0, 40_000, -25_000]; // device clocks are a little off
  const engines = skew.map((s, i) => {
    const db = createTestDb();
    open.push(db);
    return createLocalEngine({ db, deviceId: `d00000000${i + 1}`, deviceName: `Phone ${i + 1}`, now: () => T0 + tick * 1000 + s });
  });
  return { rnd, server, engines, advance: (ms = 1000) => (tick += Math.max(1, Math.round(ms / 1000))) };
}

const ids = (db: SqlDb, sql: string): string[] => db.all<{ id: string }>(sql).map((r) => r.id);

/** One random command. Failures (NOT_FOUND, HAS_BALANCE, ...) are fine: they must simply write nothing. */
function randomCommand(e: LocalEngine, rnd: Rnd): void {
  const customers = ids(e.db, `SELECT id FROM customers WHERE id != '${WALKIN_CUSTOMER_ID}' ORDER BY id`);
  const products = ids(e.db, 'SELECT id FROM products ORDER BY id');
  const entries = ids(e.db, 'SELECT id FROM entries ORDER BY id');
  const anyCustomer = () => (rnd() < 0.25 ? WALKIN_CUSTOMER_ID : pick(rnd, customers) ?? WALKIN_CUSTOMER_ID);
  const r = rnd();
  if (r < 0.06 || customers.length < 2) {
    e.cmd.createCustomer({ name: pick(rnd, NAMES)!, phone: rnd() < 0.6 ? `90000000${String(int(rnd, 1, 99)).padStart(2, '0')}` : null, creditLimitPaise: rnd() < 0.3 ? int(rnd, 1, 50) * 10_000 : null });
  } else if (r < 0.1 || products.length < 2) {
    e.cmd.createProduct({ name: pick(rnd, ITEMS)!, unit: rnd() < 0.5 ? 'kg' : 'pcs', pricePaise: int(rnd, 10, 200) * 100, lowStockMilli: 2000, openingStockMilli: rnd() < 0.8 ? int(rnd, 0, 20) * 1000 : 0 });
  } else if (r < 0.34) {
    const lines = Array.from({ length: int(rnd, 1, 3) }, () => ({ productId: pick(rnd, products)!, qtyMilli: int(rnd, 1, 4) * 500, unitPricePaise: int(rnd, 10, 200) * 100 }));
    const customerId = anyCustomer();
    e.cmd.recordSale({ customerId, lines, paidNowPaise: customerId !== WALKIN_CUSTOMER_ID && rnd() < 0.3 ? int(rnd, 1, 50) * 100 : 0, paidMethod: pick(rnd, METHODS) });
  } else if (r < 0.46) {
    e.cmd.recordPayment({ customerId: pick(rnd, customers)!, amountPaise: int(rnd, 1, 300) * 100, method: pick(rnd, METHODS)! });
  } else if (r < 0.52) {
    e.cmd.adjustBalance({ customerId: pick(rnd, customers)!, targetBalancePaise: int(rnd, 0, 100) * 100, reason: 'Counted with customer' });
  } else if (r < 0.6) {
    const entryId = pick(rnd, entries);
    if (entryId) e.cmd.voidEntry({ entryId, reason: 'Entered by mistake' });
  } else if (r < 0.68) {
    const entryId = pick(rnd, entries);
    if (!entryId) return;
    if (rnd() < 0.5) e.cmd.correctEntry({ entryId, reason: 'Wrong amount', payment: { amountPaise: int(rnd, 1, 300) * 100, method: pick(rnd, METHODS)! } });
    else e.cmd.correctEntry({ entryId, reason: 'Wrong items', sale: { lines: [{ productId: pick(rnd, products)!, qtyMilli: int(rnd, 1, 4) * 500, unitPricePaise: int(rnd, 10, 200) * 100 }] } });
  } else if (r < 0.74) {
    const id = pick(rnd, customers)!;
    const f = rnd();
    e.cmd.updateCustomer(id, f < 0.4 ? { name: pick(rnd, NAMES)! } : f < 0.7 ? { phone: `90000000${String(int(rnd, 1, 99)).padStart(2, '0')}` } : { creditLimitPaise: int(rnd, 0, 50) * 10_000 });
  } else if (r < 0.78) {
    e.cmd.setCustomerArchived(pick(rnd, customers)!, rnd() < 0.6);
  } else if (r < 0.82) {
    e.cmd.mergeCustomers({ sourceId: pick(rnd, customers)!, targetId: pick(rnd, customers)! });
  } else if (r < 0.87) {
    const f = rnd();
    e.cmd.updateProduct(pick(rnd, products)!, f < 0.4 ? { pricePaise: int(rnd, 10, 200) * 100 } : f < 0.7 ? { name: pick(rnd, ITEMS)! } : f < 0.85 ? { lowStockMilli: int(rnd, 0, 5) * 1000 } : { archived: rnd() < 0.5 });
  } else if (r < 0.93) {
    const count = rnd() < 0.3;
    e.cmd.adjustStock({ productId: pick(rnd, products)!, mode: count ? 'count' : 'delta', valueMilli: count ? int(rnd, 0, 30) * 1000 : (rnd() < 0.7 ? 1 : -1) * int(rnd, 1, 10) * 1000, reason: pick(rnd, REASONS)! });
  } else if (r < 0.98) {
    const c = pick(rnd, e.q.conflicts('open'));
    if (c) e.cmd.resolveConflict({ conflictId: c.id, action: pick(rnd, ACTIONS)! });
  } else {
    e.cmd.updateSettings(rnd() < 0.5 ? { shopName: pick(rnd, ['Sri Balaji Kirana', 'Balaji Stores'])! } : { upiId: rnd() < 0.5 ? 'balaji@upi' : null });
  }
}

function expectIntegrity(e: LocalEngine, where: string): void {
  const rep = e.integrity();
  expect(rep.mismatches, `${where} ${e.deviceName}`).toEqual([]);
  expect(rep.ok).toBe(true);
}

function runSeed(seed: number, rounds: number) {
  const w = makeWorld(seed);
  const [first] = w.engines;
  // A shared starting catalogue, synced to everyone, so later offline work collides on the same customers and products.
  for (let i = 0; i < 6; i++) {
    w.advance();
    first!.cmd.createCustomer({ name: NAMES[i]!, phone: `900000000${i + 1}` });
  }
  for (let i = 0; i < 5; i++) {
    w.advance();
    first!.cmd.createProduct({ name: ITEMS[i]!, unit: 'kg', pricePaise: 5000 + i * 1000, lowStockMilli: 2000, openingStockMilli: 10_000 });
  }
  syncEveryone(w.engines, w.server);

  let rejectRate = 0;
  w.server.rejectIf = (op) => op.type !== 'customer.create' && op.type !== 'product.create' && w.rnd() < rejectRate;
  for (let round = 0; round < rounds; round++) {
    rejectRate = round % 4 === 3 ? 0.08 : 0;
    for (const e of w.engines) {
      const n = int(w.rnd, 2, 8);
      for (let k = 0; k < n; k++) {
        w.advance(int(w.rnd, 1, 120) * 1000);
        randomCommand(e, w.rnd);
      }
    }
    for (const e of w.engines) {
      const s = w.rnd();
      if (s < 0.2) continue; // stays offline this round
      pushAll(e, w.server, { batch: int(w.rnd, 1, 25), dropAck: s < 0.3 });
      if (w.rnd() < 0.8) pullAll(e, w.server, int(w.rnd, 1, 40));
    }
    for (const e of w.engines) expectIntegrity(e, `seed ${seed} round ${round}`);
  }

  w.server.rejectIf = null;
  syncEveryone(w.engines, w.server);
  const expected = stateChecksum(foldShop(w.server.seqOps()));
  for (const e of w.engines) {
    expect(e.pendingOps(10)).toEqual([]);
    expectIntegrity(e, `seed ${seed} final`);
    expect(e.checksum(), `seed ${seed} ${e.deviceName} vs server`).toBe(expected);
    expect(projectionChecksum(e.db), `seed ${seed} ${e.deviceName} projections`).toBe(expected);
  }
  const rebuilt = first!.rebuild();
  expect(rebuilt.mismatches).toEqual([]);
  expect(projectionChecksum(first!.db)).toBe(expected);
  if (process.env.KHATA_EQ_STATS) {
    const types: Record<string, number> = {};
    for (const s of w.server.log) types[s.op.type] = (types[s.op.type] ?? 0) + 1;
    const kinds: Record<string, number> = {};
    for (const c of first!.q.conflicts('all')) kinds[`${c.kind}:${c.status}`] = (kinds[`${c.kind}:${c.status}`] ?? 0) + 1;
    const rejected = w.engines.map((e) => e.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM ops WHERE sync_status = 'rejected'")?.n);
    const merged = first!.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM customers WHERE merged_into_id IS NOT NULL')?.n;
    console.log(JSON.stringify({ seed, ops: w.server.log.length, rejected, merged, types, kinds }));
  }
  return { opCount: w.server.log.length, conflicts: first!.q.conflicts('all').length };
}

describe('local equivalence (A3 gate)', () => {
  const extra = Number(process.env.KHATA_EQ_SEEDS ?? '0');
  const seeds = [1, 2, 3, 4, 5, 6, ...Array.from({ length: extra }, (_, i) => 100 + i)];
  it.each(seeds)('seed %i: projections equal foldShop on every device and after sync', (seed) => {
    const out = runSeed(seed, 14);
    expect(out.opCount).toBeGreaterThan(50);
  });

  it('produces conflicts across the seeds (the test exercises conflict projection)', () => {
    let total = 0;
    for (const seed of [7, 8]) total += runSeed(seed, 10).conflicts;
    expect(total).toBeGreaterThan(0);
  });
});
