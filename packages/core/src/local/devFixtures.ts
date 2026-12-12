// Dev fixtures: synthetic rows written straight into projection tables so screens have data before A3.
// Judge panel button "Insert dev fixtures". Idempotent (INSERT OR REPLACE). Synthetic phones only (9000000001..).
import { WALKIN_CUSTOMER_ID } from '../model/primitives';
import { normalizeName } from '../lib/text';
import { dayKeyIST } from '../lib/time';
import { lineTotalOf } from '../lib/money';
import type { SqlDb } from './sqlDb';

const DEV = 'dfixture01';
const HLC0 = `0000000000000-0000-${DEV}`;
const id = (n: number) => `019b0000-0000-7000-8000-${n.toString(16).padStart(12, '0')}`;

const CUSTOMERS: { n: number; name: string; phone: string | null; limit: number | null }[] = [
  { n: 1, name: 'Ramesh Kumar', phone: '9000000001', limit: 200_000 },
  { n: 2, name: 'Lakshmi Devi', phone: '9000000002', limit: null },
  { n: 3, name: 'Abdul Rahman', phone: '9000000003', limit: 100_000 },
  { n: 4, name: 'Priya Shetty', phone: null, limit: null },
  { n: 5, name: 'Manjunath Gowda', phone: '9000000005', limit: null },
];

const PRODUCTS: { n: number; name: string; unit: 'pcs' | 'kg' | 'l' | 'pack'; price: number; stock: number; low: number; category: string }[] = [
  { n: 101, name: 'Sunflower Oil 1L', unit: 'pcs', price: 16_500, stock: 1_000, low: 3_000, category: 'Oil' },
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

/** Writes 5 customers (+ walk-in), 8 products and 10 entries directly into the projections. */
export function insertDevFixtures(db: SqlDb, now: number = Date.now()): void {
  const DAY = 86_400_000;
  const price = new Map(PRODUCTS.map((p) => [p.n, p]));
  db.tx(() => {
    db.run(
      `INSERT OR REPLACE INTO customers (id, name, name_norm, phone, note, credit_limit_paise, archived, merged_into_id, balance_paise,
        total_credit_paise, total_paid_paise, last_activity_at, created_at, created_hlc, created_by_device, updated_hlc)
       VALUES (?, 'Walk-in / cash', 'walk-in / cash', NULL, NULL, NULL, 0, NULL, 0, 0, 0, NULL, 0, ?, ?, ?)`,
      [WALKIN_CUSTOMER_ID, HLC0, DEV, HLC0],
    );
    for (const p of PRODUCTS) {
      db.run(
        `INSERT OR REPLACE INTO products (id, name, name_norm, unit, price_paise, low_stock_milli, category, archived, stock_milli, sold_count, created_at, created_hlc, updated_hlc)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 0, ?, ?, ?)`,
        [id(p.n), p.name, normalizeName(p.name), p.unit, p.price, p.low, p.category, p.stock, now - 7 * DAY, HLC0, HLC0],
      );
    }
    const balance = new Map<number, { bal: number; credit: number; paid: number; last: number }>();
    for (const e of ENTRIES) {
      const at = now - e.daysAgo * DAY - (210 - e.n) * 60_000;
      const hlc = `${String(at).padStart(13, '0')}-0000-${DEV}`;
      const lines = (e.lines ?? []).map((l, i) => {
        const p = price.get(l.product)!;
        return { i, p, qty: l.qtyMilli, total: lineTotalOf(l.qtyMilli, p.price) };
      });
      const amount = e.kind === 'sale' ? lines.reduce((s, l) => s + l.total, 0) : -(e.amount ?? 0);
      db.run(
        `INSERT OR REPLACE INTO entries (id, customer_id, kind, amount_paise, status, replaces_id, root_id, method, note, reason, hlc, wall_time, day_key, device_id, op_id, item_count)
         VALUES (?, ?, ?, ?, 'active', NULL, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?)`,
        [id(e.n), id(e.customer), e.kind, amount, id(e.n), e.method ?? null, hlc, at, dayKeyIST(at), DEV, id(e.n + 1000), lines.length],
      );
      for (const l of lines) {
        db.run(
          `INSERT OR REPLACE INTO entry_lines (entry_id, line_no, product_id, name, unit, qty_milli, unit_price_paise, line_total_paise) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [id(e.n), l.i, id(l.p.n), l.p.name, l.p.unit, l.qty, l.p.price, l.total],
        );
      }
      const b = balance.get(e.customer) ?? { bal: 0, credit: 0, paid: 0, last: 0 };
      b.bal += amount;
      if (amount > 0) b.credit += amount;
      else b.paid += -amount;
      b.last = Math.max(b.last, at);
      balance.set(e.customer, b);
    }
    for (const c of CUSTOMERS) {
      const b = balance.get(c.n) ?? { bal: 0, credit: 0, paid: 0, last: 0 };
      db.run(
        `INSERT OR REPLACE INTO customers (id, name, name_norm, phone, note, credit_limit_paise, archived, merged_into_id, balance_paise,
          total_credit_paise, total_paid_paise, last_activity_at, created_at, created_hlc, created_by_device, updated_hlc)
         VALUES (?, ?, ?, ?, NULL, ?, 0, NULL, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id(c.n), c.name, normalizeName(c.name), c.phone, c.limit, b.bal, b.credit, b.paid, b.last || null, now - 7 * DAY, HLC0, DEV, HLC0],
      );
    }
    db.run('INSERT OR IGNORE INTO devices (id, name, is_simulator) VALUES (?, ?, 0)', [DEV, 'Dev fixtures']);
  });
}
