// Daily and monthly summaries over the SQL projections (pure TS + SQL, runs on phone and in tests).
// GOLDEN: getCreditTotalForDay. Track D implements getDailySummary / getMonthlySummary in D4.
import { WALKIN_CUSTOMER_ID, type ReadDb, type Unit } from '@khata/core';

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

export function getDailySummary(db: ReadDb, dayKey: string): DailySummary {
  void db;
  void dayKey;
  throw new Error('NOT_IMPLEMENTED: getDailySummary (task D4)');
}

export function getMonthlySummary(db: ReadDb, monthKey: string): MonthlySummary {
  void db;
  void monthKey;
  throw new Error('NOT_IMPLEMENTED: getMonthlySummary (task D4)');
}
