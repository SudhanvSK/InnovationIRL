// `npm run seed:generate`: builds deterministic 60-day seed ops from data/*.json (Track D task D10).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { z } from 'zod';
import {
  createLocalEngine,
  setRandomSource,
  WALKIN_CUSTOMER_ID,
  type Op,
  type PayMethod,
  type Result,
} from '@khata/core';
import { createTestDb, seededRandom, seededRandomBytes } from '@khata/core/testing';
import { SeedCustomer, SeedProduct } from './schema';
import { pickWeightedUnique, shuffle } from './random';

const HERE = dirname(fileURLToPath(import.meta.url));
const SEED_DIR = resolve(HERE, '..');
const DEVICE_ID = 'dseed00001';
const IST_OFFSET_MS = 19_800_000;
const HOUR_MS = 3_600_000;
const MIN_MS = 60_000;

export type SeedStats = {
  opCount: number;
  customers: number;
  products: number;
  entries: number;
  lowStock: string[];
  negativeStock: string[];
  openConflicts: number;
};

export type GenerateSeedResult = {
  ops: Op[];
  checksum: string;
  stats: SeedStats;
};

type CustomerRecord = SeedCustomer & { id: string };
type ProductRecord = SeedProduct & { id: string; openingMilli: number };

type DailyIntent =
  | { kind: 'walkin' }
  | { kind: 'credit'; customer: CustomerRecord }
  | { kind: 'payment'; customer: CustomerRecord };

const CREDIT_PROB: Record<SeedCustomer['profile'], number> = {
  regular: 0.45,
  occasional: 0.12,
  bulk: 0.15,
  slow_payer: 0.3,
};

function mustOk<T>(res: Result<T>, what: string): T {
  if (!res.ok) {
    throw new Error(`${what} failed (${res.error.code}): ${res.error.message}`);
  }
  return res.value;
}

function loadSeedData(): { customers: SeedCustomer[]; products: SeedProduct[] } {
  const rawCustomers = JSON.parse(readFileSync(resolve(SEED_DIR, 'data', 'customers.json'), 'utf8'));
  const rawProducts = JSON.parse(readFileSync(resolve(SEED_DIR, 'data', 'products.json'), 'utf8'));
  return {
    customers: z.array(SeedCustomer).parse(rawCustomers),
    products: z.array(SeedProduct).parse(rawProducts),
  };
}

function dayMidnight(d: number): number {
  return Date.UTC(2026, 9, 13 + d) - IST_OFFSET_MS;
}

function pickLineQtyMilli(product: SeedProduct, bulk: boolean, rand: () => number): number {
  let base: number;
  if (product.unit === 'kg') {
    const choices = [500, 1000, 2000] as const;
    base = choices[Math.floor(rand() * choices.length)]!;
  } else {
    base = (1 + Math.floor(rand() * 3)) * 1000;
  }
  return bulk ? base * 3 : base;
}

/** Generate deterministic seed operations and summary stats over `days` IST days. */
export function generateSeed(opts?: { days?: number; seed?: number }): GenerateSeedResult {
  const days = opts?.days ?? 60;
  const seed = opts?.seed ?? 20261212;
  const { customers: seedCustomers, products: seedProducts } = loadSeedData();

  setRandomSource(seededRandomBytes(seed));
  const rand = seededRandom(seed);

  const START = Date.UTC(2026, 9, 13, 2, 30); // 13 Oct 2026 08:00 IST
  let nowMs = START - 1000;
  const now = () => nowMs;
  const advanceTo = (targetMs: number) => {
    nowMs = targetMs > nowMs ? targetMs : nowMs + 1000;
  };

  const db = createTestDb();
  try {
    const engine = createLocalEngine({ db, deviceId: DEVICE_ID, deviceName: 'Seed', now });

    // Step 1: Day 0, 08:00 settings, 40 products, customers c01..c20.
    advanceTo(START);
    mustOk(
      engine.cmd.updateSettings({
        shopName: 'Hubballi Demo Kirana',
        ownerPhone: '9000000099',
        upiId: 'ksdemo@upi',
        lowStockDefaultMilli: 5000,
        reminderFooter: 'Hubballi Demo Kirana, Vidyanagar. Thank you for shopping with us.',
      }),
      'updateSettings',
    );

    const products: ProductRecord[] = [];
    const productByKey = new Map<string, ProductRecord>();
    for (const sp of seedProducts) {
      advanceTo(START);
      const openingMilli = Math.round(sp.openingStock * 1000);
      const { productId } = mustOk(
        engine.cmd.createProduct({
          name: sp.name,
          unit: sp.unit,
          pricePaise: Math.round(sp.priceRupees * 100),
          lowStockMilli: Math.round(sp.lowStock * 1000),
          category: sp.category,
          openingStockMilli: openingMilli,
        }),
        `createProduct(${sp.key})`,
      );
      const rec: ProductRecord = { ...sp, id: productId, openingMilli };
      products.push(rec);
      productByKey.set(sp.key, rec);
    }

    const activeCustomers: CustomerRecord[] = [];
    const customerByKey = new Map<string, CustomerRecord>();
    const addCustomer = (sc: SeedCustomer, atMs: number) => {
      advanceTo(atMs);
      const { customerId } = mustOk(
        engine.cmd.createCustomer({
          name: sc.name,
          phone: sc.phone,
          note: sc.note,
          creditLimitPaise: sc.creditLimitRupees !== null ? sc.creditLimitRupees * 100 : null,
        }),
        `createCustomer(${sc.key})`,
      );
      const rec: CustomerRecord = { ...sc, id: customerId };
      activeCustomers.push(rec);
      customerByKey.set(sc.key, rec);
    };

    for (const sc of seedCustomers.slice(0, 20)) {
      addCustomer(sc, START);
    }

    const lateCustomerSchedule = new Map<number, SeedCustomer>([
      [10, seedCustomers[20]!],
      [20, seedCustomers[21]!],
      [30, seedCustomers[22]!],
      [40, seedCustomers[23]!],
      [50, seedCustomers[24]!],
    ]);

    const restockLowProducts = (atMs: number, skipKeys?: Set<string>) => {
      for (const p of products) {
        if (skipKeys?.has(p.key)) continue;
        const cur = engine.q.product(p.id);
        if (!cur) continue;
        if (cur.stockMilli < 2 * cur.lowStockMilli) {
          const delta = p.openingMilli - cur.stockMilli;
          if (delta > 0) {
            advanceTo(atMs);
            mustOk(
              engine.cmd.adjustStock({
                productId: p.id,
                mode: 'delta',
                valueMilli: delta,
                reason: 'restock',
                note: 'Morning restock',
              }),
              `restock(${p.key})`,
            );
          }
        }
      }
    };

    const buildSaleLines = (count: number, bulk: boolean) => {
      const chosen = pickWeightedUnique(products, count, (p) => p.popularity, rand);
      const lines: { productId: string; qtyMilli: number; unitPricePaise: number }[] = [];
      for (const p of chosen) {
        const cur = engine.q.product(p.id);
        const qtyMilli = pickLineQtyMilli(p, bulk, rand);
        if (!cur || cur.stockMilli < qtyMilli) continue;
        lines.push({ productId: p.id, qtyMilli, unitPricePaise: cur.pricePaise });
      }
      return lines;
    };

    for (let d = 0; d < days; d++) {
      const midnight = dayMidnight(d);

      // Step 1 (continued): add c21..c25 at 08:05 on days 10, 20, 30, 40, 50.
      const lateCustomer = lateCustomerSchedule.get(d);
      if (lateCustomer) {
        addCustomer(lateCustomer, midnight + 8 * HOUR_MS + 5 * MIN_MS);
      }

      // Step 2: 08:30 morning restock.
      restockLowProducts(midnight + 8 * HOUR_MS + 30 * MIN_MS);

      // Step 6 morning price / customer updates.
      if (d === 15) {
        const toor = productByKey.get('p02');
        if (toor) {
          advanceTo(midnight + 8 * HOUR_MS + 45 * MIN_MS);
          mustOk(engine.cmd.updateProduct(toor.id, { pricePaise: 17_000 }), 'priceUpdate(p02)');
        }
      } else if (d === 45) {
        const sugar = productByKey.get('p03');
        if (sugar) {
          advanceTo(midnight + 8 * HOUR_MS + 45 * MIN_MS);
          mustOk(engine.cmd.updateProduct(sugar.id, { pricePaise: 4_800 }), 'priceUpdate(p03)');
        }
      }
      if (d === 30) {
        const c08 = customerByKey.get('c08');
        if (c08) {
          advanceTo(midnight + 8 * HOUR_MS + 50 * MIN_MS);
          mustOk(
            engine.cmd.updateCustomer(c08.id, { phone: '9000000030', note: 'New number' }),
            'updateCustomer(c08)',
          );
        }
      }

      // Step 3: Build daily intents and shuffle them.
      const intents: DailyIntent[] = [];
      const walkinCount = 6 + Math.floor(rand() * 9);
      for (let i = 0; i < walkinCount; i++) {
        intents.push({ kind: 'walkin' });
      }
      for (const customer of activeCustomers) {
        if (rand() < CREDIT_PROB[customer.profile]) {
          intents.push({ kind: 'credit', customer });
        }
        intents.push({ kind: 'payment', customer });
      }
      shuffle(intents, rand);

      const startWindow = midnight + 9 * HOUR_MS;
      const endWindow = midnight + (d === days - 1 ? 20 : 21) * HOUR_MS;
      const span = endWindow - startWindow;
      let lastCreditSaleId: string | null = null;
      let lastCustomerPaymentId: string | null = null;

      for (let i = 0; i < intents.length; i++) {
        const intent = intents[i]!;
        const slotMs =
          intents.length > 1
            ? startWindow + Math.floor((i * span) / (intents.length - 1))
            : startWindow;

        if (intent.kind === 'walkin') {
          const lineCount = 1 + Math.floor(rand() * 3);
          const paidMethod: PayMethod = rand() < 0.35 ? 'upi' : 'cash';
          const lines = buildSaleLines(lineCount, false);
          if (lines.length === 0) continue;
          advanceTo(slotMs);
          mustOk(
            engine.cmd.recordSale({ customerId: WALKIN_CUSTOMER_ID, lines, paidMethod }),
            'walkinSale',
          );
        } else if (intent.kind === 'credit') {
          const profile = intent.customer.profile;
          const lineCount =
            profile === 'regular'
              ? 1 + Math.floor(rand() * 4)
              : profile === 'bulk'
                ? 4 + Math.floor(rand() * 5)
                : 1 + Math.floor(rand() * 3);
          const lines = buildSaleLines(lineCount, profile === 'bulk');
          if (lines.length === 0) continue;
          advanceTo(slotMs);
          const { entryId } = mustOk(
            engine.cmd.recordSale({ customerId: intent.customer.id, lines }),
            `creditSale(${intent.customer.key})`,
          );
          lastCreditSaleId = entryId;
        } else {
          const custView = engine.q.customer(intent.customer.id);
          const B = custView?.balancePaise ?? 0;
          const profile = intent.customer.profile;
          let amountPaise = 0;

          if (profile === 'regular') {
            if (B >= 150_000 && rand() < 0.35) {
              amountPaise = Math.floor(B / 10_000) * 10_000;
            }
          } else if (profile === 'occasional') {
            if (B > 0 && rand() < 0.2) {
              amountPaise = B;
            }
          } else if (profile === 'bulk') {
            if (d % 7 === 4 && B > 0) {
              const frac = 0.7 + rand() * 0.3;
              amountPaise = Math.floor((B * frac) / 10_000) * 10_000;
            }
          } else if (profile === 'slow_payer') {
            if (B > 0 && rand() < 0.07) {
              const frac = 0.2 + rand() * 0.2;
              amountPaise = Math.floor((B * frac) / 5_000) * 5_000;
            }
          }

          if (amountPaise < 5_000) continue;

          const method: PayMethod =
            profile === 'bulk'
              ? 'upi'
              : profile === 'slow_payer'
                ? 'cash'
                : rand() < 0.5
                  ? 'upi'
                  : 'cash';

          advanceTo(slotMs);
          const { entryId } = mustOk(
            engine.cmd.recordPayment({ customerId: intent.customer.id, amountPaise, method }),
            `payment(${intent.customer.key})`,
          );
          lastCustomerPaymentId = entryId;
        }
      }

      // Step 6 evening special events.
      if (d === 20 && lastCreditSaleId) {
        advanceTo(midnight + 21 * HOUR_MS + 5 * MIN_MS);
        mustOk(
          engine.cmd.voidEntry({ entryId: lastCreditSaleId, reason: 'Entered by mistake' }),
          'voidDay20',
        );
      } else if (d === 35 && lastCreditSaleId) {
        const entry = engine.q.entry(lastCreditSaleId);
        if (entry && entry.lines.length > 0) {
          const newLines = entry.lines.map((l, idx) => ({
            productId: l.productId,
            qtyMilli: idx === 0 ? l.qtyMilli + 1000 : l.qtyMilli,
            unitPricePaise: l.unitPricePaise,
          }));
          advanceTo(midnight + 21 * HOUR_MS + 5 * MIN_MS);
          mustOk(
            engine.cmd.correctEntry({
              entryId: lastCreditSaleId,
              reason: 'Wrong quantity',
              sale: { lines: newLines, note: entry.note },
            }),
            'correctDay35',
          );
        }
      } else if (d === 50 && lastCustomerPaymentId) {
        advanceTo(midnight + 21 * HOUR_MS + 5 * MIN_MS);
        mustOk(
          engine.cmd.voidEntry({ entryId: lastCustomerPaymentId, reason: 'Duplicate' }),
          'voidDay50',
        );
      }

      // Step 7: Last day sequence.
      if (d === days - 1) {
        const c02 = customerByKey.get('c02');
        if (c02) {
          const wanted: [string, number][] = [
            ['p01', 5000],
            ['p03', 2000],
            ['p20', 2000],
            ['p18', 1000],
          ];
          const lines: { productId: string; qtyMilli: number; unitPricePaise: number }[] = [];
          for (const [k, qtyMilli] of wanted) {
            const pRec = productByKey.get(k);
            const cur = pRec ? engine.q.product(pRec.id) : null;
            if (cur && cur.stockMilli >= qtyMilli) {
              lines.push({ productId: cur.id, qtyMilli, unitPricePaise: cur.pricePaise });
            }
          }
          if (lines.length > 0) {
            advanceTo(midnight + 20 * HOUR_MS + 30 * MIN_MS);
            mustOk(engine.cmd.recordSale({ customerId: c02.id, lines }), 'lastDaySale(c02)');
          }
        }

        const c01 = customerByKey.get('c01');
        if (c01) {
          const curC01 = engine.q.customer(c01.id);
          if (curC01 && curC01.balancePaise !== 80_000) {
            advanceTo(midnight + 20 * HOUR_MS + 45 * MIN_MS);
            mustOk(
              engine.cmd.adjustBalance({
                customerId: c01.id,
                targetBalancePaise: 80_000,
                reason: 'Matched with paper book',
              }),
              'lastDayAdjust(c01)',
            );
          }
        }

        const skipLowKeys = new Set(['p02', 'p04', 'p18', 'p24']);
        restockLowProducts(midnight + 21 * HOUR_MS, skipLowKeys);

        const countTargets: [string, number][] = [
          ['p04', 1000],
          ['p18', 2000],
          ['p02', 3000],
          ['p24', 6000],
        ];
        for (const [k, targetMilli] of countTargets) {
          const pRec = productByKey.get(k);
          const cur = pRec ? engine.q.product(pRec.id) : null;
          if (cur && cur.stockMilli !== targetMilli) {
            advanceTo(midnight + 21 * HOUR_MS);
            mustOk(
              engine.cmd.adjustStock({
                productId: cur.id,
                mode: 'count',
                valueMilli: targetMilli,
                reason: 'count',
                note: 'Evening stock count',
              }),
              `lastDayCount(${k})`,
            );
          }
        }
      }
    }

    const ops = engine.exportOps();
    const checksum = engine.checksum();
    const allProducts = engine.q.products({ includeArchived: true });
    const lowStock = allProducts.filter((p) => p.isLow).map((p) => p.name).sort();
    const negativeStock = allProducts.filter((p) => p.isNegative).map((p) => p.name).sort();
    const openConflicts = engine.q.conflicts('open').length;
    const entries = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM entries')?.n ?? 0;

    return {
      ops,
      checksum,
      stats: {
        opCount: ops.length,
        customers: activeCustomers.length,
        products: products.length,
        entries,
        lowStock,
        negativeStock,
        openConflicts,
      },
    };
  } finally {
    db.close();
  }
}

function runCli(): void {
  const result = generateSeed();
  const outPath = resolve(SEED_DIR, 'out', 'seed-ops.json');
  mkdirSync(dirname(outPath), { recursive: true });
  const body = `[\n${result.ops.map((o) => JSON.stringify(o)).join(',\n')}\n]\n`;
  writeFileSync(outPath, body, 'utf8');
  console.log(
    `seed: ${result.stats.opCount} ops, checksum ${result.checksum.slice(0, 16)}, low stock: ${result.stats.lowStock.join(', ')}`,
  );
}

const isCli =
  typeof process !== 'undefined' &&
  typeof process.argv[1] === 'string' &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url;

if (isCli) {
  runCli();
}
