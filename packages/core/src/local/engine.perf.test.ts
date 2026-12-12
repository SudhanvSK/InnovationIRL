// Timing probe for A9 (skipped unless KHATA_PERF=1): a phone with about 5,000 ops writes, pushes, and a second phone
// pulls and projects them. Prints milliseconds; asserts only that projections stay equal to the fold.
// Run: KHATA_PERF=1 npx vitest run packages/core/src/local/engine.perf.test.ts --silent=false
import { afterEach, expect, it } from 'vitest';
import { createTestDb, seededRandom } from '../testing';
import { WALKIN_CUSTOMER_ID } from '../model/primitives';
import { createLocalEngine } from './engine';
import { MemoryServer, pullAll, pushAll } from './testkit';
import type { SqlDb } from './sqlDb';

const open: (SqlDb & { close(): void })[] = [];
afterEach(() => {
  for (const db of open.splice(0)) db.close();
});
const testDb = () => {
  const db = createTestDb();
  open.push(db);
  return db;
};

it.skipIf(!process.env.KHATA_PERF)('perf: write, push, then pull and project about 5,000 ops', { timeout: 600_000 }, () => {
  let t = Date.UTC(2026, 11, 1);
  const server = new MemoryServer(() => t);
  const rnd = seededRandom(5);
  const a = createLocalEngine({ db: testDb(), deviceId: 'd000000001', deviceName: 'A', now: () => (t += 1000) });
  const cs: string[] = [];
  const ps: string[] = [];
  const t0 = performance.now();
  for (let i = 0; i < 80; i++) {
    const r = a.cmd.createCustomer({ name: `Customer ${i}`, phone: `90000000${String((i % 99) + 1).padStart(2, '0')}` });
    if (r.ok) cs.push(r.value.customerId);
  }
  for (let i = 0; i < 40; i++) {
    const r = a.cmd.createProduct({ name: `Item ${i}`, unit: 'kg', pricePaise: 5000, lowStockMilli: 1000, openingStockMilli: 1_000_000 });
    if (r.ok) ps.push(r.value.productId);
  }
  const product = () => ps[Math.floor(rnd() * ps.length)]!;
  for (let k = 0; k < 3800; k++) {
    const c = rnd() < 0.2 ? WALKIN_CUSTOMER_ID : cs[Math.floor(rnd() * cs.length)]!;
    if (rnd() < 0.65 || c === WALKIN_CUSTOMER_ID) {
      a.cmd.recordSale({ customerId: c, lines: [{ productId: product(), qtyMilli: 1000, unitPricePaise: 5000 }, { productId: product(), qtyMilli: 500, unitPricePaise: 3000 }] });
    } else {
      a.cmd.recordPayment({ customerId: c, amountPaise: 2000, method: 'cash' });
    }
  }
  const t1 = performance.now();
  const avg = (f: () => unknown, n = 50) => {
    const s0 = performance.now();
    for (let i = 0; i < n; i++) f();
    return Number(((performance.now() - s0) / n).toFixed(2));
  };
  const line = () => [{ productId: ps[0]!, qtyMilli: 1000, unitPricePaise: 5000 }];
  const perTap = {
    walkinSaleMs: avg(() => a.cmd.recordSale({ customerId: WALKIN_CUSTOMER_ID, lines: line() })),
    creditSaleMs: avg(() => a.cmd.recordSale({ customerId: cs[1]!, lines: line() })),
    paymentMs: avg(() => a.cmd.recordPayment({ customerId: cs[2]!, amountPaise: 100, method: 'cash' })),
    customersMs: avg(() => a.q.customers()),
    dashboardMs: avg(() => a.q.dashboard()),
    auditMs: avg(() => a.q.audit()),
  };
  const t2 = performance.now();
  pushAll(a, server, { batch: 500 });
  const t3 = performance.now();
  const b = createLocalEngine({ db: testDb(), deviceId: 'd000000002', deviceName: 'B', now: () => t });
  const n = pullAll(b, server, 500);
  const t4 = performance.now();
  const rep = b.integrity();
  console.log(JSON.stringify({ ops: n, writeAllMs: Math.round(t1 - t0), ...perTap, pushMs: Math.round(t3 - t2), pullAndProjectMs: Math.round(t4 - t3), integrityMs: rep.durationMs }));
  expect(rep.mismatches).toEqual([]);
  expect(a.integrity().mismatches).toEqual([]);
});
