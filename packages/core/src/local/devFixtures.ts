// Dev fixtures (Judge panel button "Insert dev fixtures"): 5 customers, 8 products and 10 entries written through the
// real engine commands, so they become ops that sync like anything else (plan.md 8.7). Synthetic phones only (9000000001..).
// Runs once per device: a second call finds the fixture customer and does nothing.
import { WALKIN_CUSTOMER_ID } from '../model/primitives';
import type { Result } from '../model/errors';
import type { Unit } from '../model/primitives';
import { createLocalEngine } from './engine';
import type { SqlDb } from './sqlDb';

const FALLBACK_DEVICE = 'dfixture01';

const CUSTOMERS: { n: number; name: string; phone: string | null; limit: number | null }[] = [
  { n: 1, name: 'Ramesh Kumar', phone: '9000000001', limit: 200_000 },
  { n: 2, name: 'Lakshmi Devi', phone: '9000000002', limit: null },
  { n: 3, name: 'Abdul Rahman', phone: '9000000003', limit: 100_000 },
  { n: 4, name: 'Priya Shetty', phone: null, limit: null },
  { n: 5, name: 'Manjunath Gowda', phone: '9000000005', limit: null },
];

const PRODUCTS: { n: number; name: string; unit: Unit; price: number; stock: number; low: number; category: string }[] = [
  { n: 101, name: 'Sunflower Oil 1L', unit: 'pcs', price: 16_500, stock: 5_000, low: 3_000, category: 'Oil' },
  { n: 102, name: 'Rice (Sona Masoori)', unit: 'kg', price: 6_000, stock: 45_000, low: 10_000, category: 'Grains' },
  { n: 103, name: 'Toor Dal', unit: 'kg', price: 14_000, stock: 12_500, low: 5_000, category: 'Grains' },
  { n: 104, name: 'Sugar', unit: 'kg', price: 4_500, stock: 20_000, low: 5_000, category: 'Grains' },
  { n: 105, name: 'Milk 500ml', unit: 'pcs', price: 2_800, stock: 24_000, low: 10_000, category: 'Dairy' },
  { n: 106, name: 'Bread', unit: 'pcs', price: 4_000, stock: 6_000, low: 5_000, category: 'Bakery' },
  { n: 107, name: 'Biscuits', unit: 'pack', price: 1_000, stock: 40_000, low: 10_000, category: 'Snacks' },
  { n: 108, name: 'Coconut Oil', unit: 'l', price: 28_000, stock: 0, low: 2_000, category: 'Oil' },
];

type Line = { product: number; qtyMilli: number };
const ENTRIES: { n: number; customer: number; kind: 'sale' | 'payment'; amount?: number; lines?: Line[]; method?: 'cash' | 'upi'; daysAgo: number }[] = [
  { n: 201, customer: 1, kind: 'sale', lines: [{ product: 102, qtyMilli: 5_000 }, { product: 104, qtyMilli: 2_000 }], daysAgo: 3 },
  { n: 202, customer: 1, kind: 'payment', amount: 20_000, method: 'cash', daysAgo: 2 },
  { n: 203, customer: 2, kind: 'sale', lines: [{ product: 101, qtyMilli: 2_000 }, { product: 103, qtyMilli: 1_000 }], daysAgo: 2 },
  { n: 204, customer: 2, kind: 'sale', lines: [{ product: 105, qtyMilli: 4_000 }], daysAgo: 1 },
  { n: 205, customer: 3, kind: 'sale', lines: [{ product: 107, qtyMilli: 6_000 }, { product: 106, qtyMilli: 2_000 }], daysAgo: 1 },
  { n: 206, customer: 3, kind: 'payment', amount: 10_000, method: 'upi', daysAgo: 0 },
  { n: 207, customer: 4, kind: 'sale', lines: [{ product: 102, qtyMilli: 10_000 }], daysAgo: 0 },
  { n: 208, customer: 5, kind: 'sale', lines: [{ product: 101, qtyMilli: 1_000 }], daysAgo: 0 },
  { n: 209, customer: 5, kind: 'payment', amount: 16_500, method: 'cash', daysAgo: 0 },
  { n: 210, customer: 2, kind: 'payment', amount: 30_000, method: 'upi', daysAgo: 0 },
];

function must<T>(r: Result<T>, what: string): T {
  if (!r.ok) throw new Error(`dev fixtures: ${what} failed: ${r.error.code} ${r.error.message}`);
  return r.value;
}

/**
 * Writes the fixtures as this device's own ops (device id and name from meta; a fixed dev id when meta has none).
 * Entry times lie in the last 3 days so the dashboard and summaries have data. Idempotent.
 */
export function insertDevFixtures(db: SqlDb, now: number = Date.now()): void {
  if (db.get('SELECT 1 AS x FROM customers WHERE phone = ? AND name = ?', ['9000000001', 'Ramesh Kumar'])) return;
  const DAY = 86_400_000;
  const meta = (key: string) => db.get<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key])?.value ?? null;
  let t = now - 7 * DAY;
  const engine = createLocalEngine({ db, deviceId: meta('device_id') ?? FALLBACK_DEVICE, deviceName: meta('device_name') ?? 'Dev fixtures', now: () => t });
  const product = new Map<number, string>();
  const customer = new Map<number, string>();
  db.tx(() => {
    for (const p of PRODUCTS) {
      const r = engine.cmd.createProduct({ name: p.name, unit: p.unit, pricePaise: p.price, lowStockMilli: p.low, category: p.category, openingStockMilli: p.stock });
      product.set(p.n, must(r, p.name).productId);
      t += 1000;
    }
    for (const c of CUSTOMERS) {
      const r = engine.cmd.createCustomer({ name: c.name, phone: c.phone, creditLimitPaise: c.limit });
      customer.set(c.n, must(r, c.name).customerId);
      t += 1000;
    }
    const timed = ENTRIES.map((e) => ({ e, at: now - e.daysAgo * DAY - (210 - e.n) * 60_000 })).sort((a, b) => a.at - b.at);
    for (const { e, at } of timed) {
      t = at;
      const customerId = customer.get(e.customer) ?? WALKIN_CUSTOMER_ID;
      if (e.kind === 'sale') {
        const lines = (e.lines ?? []).map((l) => {
          const p = PRODUCTS.find((x) => x.n === l.product)!;
          return { productId: product.get(l.product)!, qtyMilli: l.qtyMilli, unitPricePaise: p.price };
        });
        must(engine.cmd.recordSale({ customerId, lines }), `sale ${e.n}`);
      } else {
        must(engine.cmd.recordPayment({ customerId, amountPaise: e.amount ?? 0, method: e.method ?? 'cash' }), `payment ${e.n}`);
      }
    }
  });
}
