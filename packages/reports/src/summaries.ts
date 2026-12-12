// Daily and monthly summaries over the SQL projections (pure TS + SQL, runs on phone and in tests).
// GOLDEN: getCreditTotalForDay. Track D implements getDailySummary / getMonthlySummary in D4.
import { WALKIN_CUSTOMER_ID, type ReadDb, type Unit } from '@khata/core';
import { daysOfMonth, shiftDay } from './dates';

export type ProductTotal = { productId: string; name: string; unit: Unit; qtyMilli: number; amountPaise: number };
export type CashIn = { cashPaise: number; upiPaise: number; otherPaise: number; totalPaise: number };
export type DailySummary = {
  dayKey: string;
  creditSalesPaise: number;
  creditSalesCount: number;
  cashSalesPaise: number;
  cashSalesCount: number;
  collectedPaise: number;
  collectedCount: number;
  adjustmentsPaise: number;
  adjustmentsCount: number;
  cashIn: CashIn;
  netDueChangePaise: number;
  dueAtEndPaise: number;
  newCustomers: number;
  topProducts: ProductTotal[];
};
export type MonthlySummary = Omit<DailySummary, 'dayKey' | 'dueAtEndPaise'> & {
  monthKey: string;
  dueAtStartPaise: number;
  dueAtEndPaise: number;
  days: { dayKey: string; creditSalesPaise: number; cashSalesPaise: number; collectedPaise: number }[];
  topDebtors: { customerId: string; name: string; balancePaise: number }[];
};

type KindAggregateRow = { kind: string; walkin: number; total: number; n: number };
type MethodAggregateRow = { method: string | null; total: number };
type DayKindRow = { dayKey: string; kind: string; walkin: number; total: number };
type DebtorRow = { customerId: string; name: string; balancePaise: number };

const IST_OFFSET_MS = 19_800_000;

function foldEntryAggregates(rows: KindAggregateRow[]) {
  let creditSalesPaise = 0;
  let creditSalesCount = 0;
  let cashSalesPaise = 0;
  let cashSalesCount = 0;
  let collectedPaise = 0;
  let collectedCount = 0;
  let adjustmentsPaise = 0;
  let adjustmentsCount = 0;

  for (const r of rows) {
    if (r.kind === 'sale' && r.walkin === 0) {
      creditSalesPaise += r.total;
      creditSalesCount += r.n;
    } else if (r.kind === 'sale' && r.walkin === 1) {
      cashSalesPaise += r.total;
      cashSalesCount += r.n;
    } else if (r.kind === 'payment' && r.walkin === 0) {
      collectedPaise += -r.total;
      collectedCount += r.n;
    } else if (r.kind === 'adjustment' && r.walkin === 0) {
      adjustmentsPaise += r.total;
      adjustmentsCount += r.n;
    }
  }

  return {
    creditSalesPaise,
    creditSalesCount,
    cashSalesPaise,
    cashSalesCount,
    collectedPaise,
    collectedCount,
    adjustmentsPaise,
    adjustmentsCount,
    netDueChangePaise: creditSalesPaise - collectedPaise + adjustmentsPaise,
  };
}

function foldCashIn(rows: MethodAggregateRow[]): CashIn {
  let cashPaise = 0;
  let upiPaise = 0;
  let otherPaise = 0;

  for (const r of rows) {
    if (r.method === 'cash') cashPaise += r.total;
    else if (r.method === 'upi') upiPaise += r.total;
    else otherPaise += r.total;
  }

  return {
    cashPaise,
    upiPaise,
    otherPaise,
    totalPaise: cashPaise + upiPaise + otherPaise,
  };
}

function queryDueUpTo(db: ReadDb, dayKey: string): number {
  const row = db.get<{ total: number }>(
    `SELECT COALESCE(SUM(amount_paise), 0) AS total
       FROM entries
      WHERE status = 'active' AND customer_id != ? AND day_key <= ?`,
    [WALKIN_CUSTOMER_ID, dayKey],
  );
  return row?.total ?? 0;
}

/** GOLDEN: total of active credit sales (not walk-in) on one IST day, in paise. */
export function getCreditTotalForDay(db: ReadDb, dayKey: string): number {
  const row = db.get<{ total: number }>(
    `SELECT COALESCE(SUM(amount_paise), 0) AS total
       FROM entries
      WHERE kind = 'sale' AND status = 'active' AND customer_id != ? AND day_key = ?`,
    [WALKIN_CUSTOMER_ID, dayKey],
  );
  return row?.total ?? 0;
}

/** Daily summary of sales, collections, adjustments, dues, new customers, and top products. */
export function getDailySummary(db: ReadDb, dayKey: string): DailySummary {
  const W = WALKIN_CUSTOMER_ID;

  const entryRows = db.all<KindAggregateRow>(
    `SELECT kind, CASE WHEN customer_id = ? THEN 1 ELSE 0 END AS walkin,
            COALESCE(SUM(amount_paise), 0) AS total, COUNT(*) AS n
       FROM entries
      WHERE status = 'active' AND day_key = ?
      GROUP BY kind, walkin`,
    [W, dayKey],
  );
  const methodRows = db.all<MethodAggregateRow>(
    `SELECT method, -SUM(amount_paise) AS total
       FROM entries
      WHERE status = 'active' AND kind = 'payment' AND day_key = ?
      GROUP BY method`,
    [dayKey],
  );
  const topProducts = db.all<ProductTotal>(
    `SELECT l.product_id AS productId, MAX(l.name) AS name, MAX(l.unit) AS unit,
            SUM(l.qty_milli) AS qtyMilli, SUM(l.line_total_paise) AS amountPaise
       FROM entry_lines l JOIN entries e ON e.id = l.entry_id
      WHERE e.status = 'active' AND e.kind = 'sale' AND e.day_key = ?
      GROUP BY l.product_id
      ORDER BY amountPaise DESC, productId
      LIMIT 5`,
    [dayKey],
  );
  const newCustomersRow = db.get<{ n: number }>(
    `SELECT COUNT(*) AS n
       FROM customers
      WHERE id != ? AND date((created_at + ?) / 1000, 'unixepoch') = ?`,
    [W, IST_OFFSET_MS, dayKey],
  );

  return {
    dayKey,
    ...foldEntryAggregates(entryRows),
    cashIn: foldCashIn(methodRows),
    dueAtEndPaise: queryDueUpTo(db, dayKey),
    newCustomers: newCustomersRow?.n ?? 0,
    topProducts,
  };
}

/** Monthly summary with per-day breakdown, opening/closing dues, top products, and top debtors. */
export function getMonthlySummary(db: ReadDb, monthKey: string): MonthlySummary {
  const W = WALKIN_CUSTOMER_ID;
  const monthDays = daysOfMonth(monthKey);
  const firstDay = monthDays[0] ?? `${monthKey}-01`;
  const lastDay = monthDays[monthDays.length - 1] ?? `${monthKey}-31`;

  const entryRows = db.all<KindAggregateRow>(
    `SELECT kind, CASE WHEN customer_id = ? THEN 1 ELSE 0 END AS walkin,
            COALESCE(SUM(amount_paise), 0) AS total, COUNT(*) AS n
       FROM entries
      WHERE status = 'active' AND day_key BETWEEN ? AND ?
      GROUP BY kind, walkin`,
    [W, firstDay, lastDay],
  );
  const methodRows = db.all<MethodAggregateRow>(
    `SELECT method, -SUM(amount_paise) AS total
       FROM entries
      WHERE status = 'active' AND kind = 'payment' AND day_key BETWEEN ? AND ?
      GROUP BY method`,
    [firstDay, lastDay],
  );
  const topProducts = db.all<ProductTotal>(
    `SELECT l.product_id AS productId, MAX(l.name) AS name, MAX(l.unit) AS unit,
            SUM(l.qty_milli) AS qtyMilli, SUM(l.line_total_paise) AS amountPaise
       FROM entry_lines l JOIN entries e ON e.id = l.entry_id
      WHERE e.status = 'active' AND e.kind = 'sale' AND e.day_key BETWEEN ? AND ?
      GROUP BY l.product_id
      ORDER BY amountPaise DESC, productId
      LIMIT 5`,
    [firstDay, lastDay],
  );
  const newCustomersRow = db.get<{ n: number }>(
    `SELECT COUNT(*) AS n
       FROM customers
      WHERE id != ? AND date((created_at + ?) / 1000, 'unixepoch') BETWEEN ? AND ?`,
    [W, IST_OFFSET_MS, firstDay, lastDay],
  );

  const dayKindRows = db.all<DayKindRow>(
    `SELECT day_key AS dayKey, kind, CASE WHEN customer_id = ? THEN 1 ELSE 0 END AS walkin,
            COALESCE(SUM(amount_paise), 0) AS total
       FROM entries
      WHERE status = 'active' AND day_key BETWEEN ? AND ?
      GROUP BY day_key, kind, walkin`,
    [W, firstDay, lastDay],
  );
  const byDay = new Map<string, { creditSalesPaise: number; cashSalesPaise: number; collectedPaise: number }>();
  for (const r of dayKindRows) {
    let bucket = byDay.get(r.dayKey);
    if (!bucket) {
      bucket = { creditSalesPaise: 0, cashSalesPaise: 0, collectedPaise: 0 };
      byDay.set(r.dayKey, bucket);
    }
    if (r.kind === 'sale' && r.walkin === 0) bucket.creditSalesPaise += r.total;
    else if (r.kind === 'sale' && r.walkin === 1) bucket.cashSalesPaise += r.total;
    else if (r.kind === 'payment' && r.walkin === 0) bucket.collectedPaise += -r.total;
  }

  const days = monthDays.map((dayKey) => ({
    dayKey,
    ...(byDay.get(dayKey) ?? { creditSalesPaise: 0, cashSalesPaise: 0, collectedPaise: 0 }),
  }));

  const topDebtors = db.all<DebtorRow>(
    `SELECT id AS customerId, name, balance_paise AS balancePaise
       FROM customers
      WHERE id != ? AND balance_paise > 0 AND archived = 0 AND merged_into_id IS NULL
      ORDER BY balance_paise DESC, name_norm ASC, id ASC
      LIMIT 5`,
    [W],
  );

  return {
    monthKey,
    ...foldEntryAggregates(entryRows),
    cashIn: foldCashIn(methodRows),
    dueAtStartPaise: queryDueUpTo(db, shiftDay(firstDay, -1)),
    dueAtEndPaise: queryDueUpTo(db, lastDay),
    newCustomers: newCustomersRow?.n ?? 0,
    topProducts,
    days,
    topDebtors,
  };
}
