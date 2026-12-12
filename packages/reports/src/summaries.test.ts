// GOLDEN REPORT TEST: a test DB, a few rows via the helpers, one assertion per rule.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WALKIN_CUSTOMER_ID, type SqlDb } from '@khata/core';
import { createTestDb } from '@khata/core/testing';
import { getCreditTotalForDay, getDailySummary, getMonthlySummary } from './summaries';
import { insertCustomerRow, insertEntryRow, insertLineRow } from './testRows';

let db: SqlDb & { close(): void };
beforeEach(() => {
  db = createTestDb();
  insertCustomerRow(db, {
    id: 'c1',
    name: 'Ramesh Kulkarni',
    balancePaise: 15_000,
    createdAt: Date.UTC(2026, 11, 12, 4, 30), // 2026-12-12 10:00 IST
  });
  insertCustomerRow(db, {
    id: 'c2',
    name: 'Lakshmi Hiremath',
    balancePaise: 9_000,
    createdAt: Date.UTC(2026, 10, 30, 5, 0), // 2026-11-30 10:30 IST
  });
  insertCustomerRow(db, {
    id: WALKIN_CUSTOMER_ID,
    name: 'Walk-in / cash',
    createdAt: Date.UTC(2026, 10, 30, 5, 0),
  });
});
afterEach(() => db.close());

describe('getCreditTotalForDay', () => {
  it('sums active credit sales of that day', () => {
    insertEntryRow(db, { id: 'e1', customerId: 'c1', amountPaise: 25_000, dayKey: '2026-12-12' });
    insertEntryRow(db, { id: 'e2', customerId: 'c1', amountPaise: 5_000, dayKey: '2026-12-12' });
    expect(getCreditTotalForDay(db, '2026-12-12')).toBe(30_000);
  });

  it('ignores walk-in sales, payments, voided sales and other days', () => {
    insertEntryRow(db, { id: 'e1', customerId: 'c1', amountPaise: 25_000, dayKey: '2026-12-12' });
    insertEntryRow(db, { id: 'e2', customerId: WALKIN_CUSTOMER_ID, amountPaise: 5_000, dayKey: '2026-12-12' });
    insertEntryRow(db, { id: 'e3', customerId: 'c1', kind: 'payment', amountPaise: -10_000, dayKey: '2026-12-12', method: 'upi' });
    insertEntryRow(db, { id: 'e4', customerId: 'c1', amountPaise: 9_999, status: 'voided', dayKey: '2026-12-12' });
    insertEntryRow(db, { id: 'e5', customerId: 'c1', amountPaise: 7_000, dayKey: '2026-12-11' });
    expect(getCreditTotalForDay(db, '2026-12-12')).toBe(25_000);
  });

  it('is 0 for a day with no rows', () => {
    expect(getCreditTotalForDay(db, '2026-01-01')).toBe(0);
  });
});

function seedReportFixture(): void {
  insertEntryRow(db, { id: 'e1', customerId: 'c1', kind: 'sale', amountPaise: 25_000, dayKey: '2026-12-12' });
  insertLineRow(db, {
    entryId: 'e1',
    lineNo: 1,
    productId: 'p01',
    name: 'Sona Masoori Rice',
    unit: 'kg',
    qtyMilli: 2000,
    unitPricePaise: 6200,
    lineTotalPaise: 12_400,
  });
  insertLineRow(db, {
    entryId: 'e1',
    lineNo: 2,
    productId: 'p02',
    name: 'Toor Dal',
    unit: 'kg',
    qtyMilli: 1000,
    unitPricePaise: 12_600,
    lineTotalPaise: 12_600,
  });

  insertEntryRow(db, { id: 'e2', customerId: 'c1', kind: 'payment', amountPaise: -10_000, dayKey: '2026-12-12', method: 'upi' });
  insertEntryRow(db, { id: 'e3', customerId: WALKIN_CUSTOMER_ID, kind: 'sale', amountPaise: 5_000, dayKey: '2026-12-12' });
  insertLineRow(db, {
    entryId: 'e3',
    lineNo: 1,
    productId: 'p03',
    name: 'Sugar',
    unit: 'kg',
    qtyMilli: 1000,
    unitPricePaise: 5_000,
    lineTotalPaise: 5_000,
  });
  insertEntryRow(db, { id: 'e4', customerId: WALKIN_CUSTOMER_ID, kind: 'payment', amountPaise: -5_000, dayKey: '2026-12-12', method: 'cash' });
  insertEntryRow(db, { id: 'e5', customerId: 'c2', kind: 'adjustment', amountPaise: 2_000, dayKey: '2026-12-12' });
  insertEntryRow(db, { id: 'e6', customerId: 'c2', kind: 'sale', amountPaise: 9_999, status: 'voided', dayKey: '2026-12-12' });
  insertEntryRow(db, { id: 'e7', customerId: 'c2', kind: 'sale', amountPaise: 7_000, dayKey: '2026-12-11' });
}

describe('getDailySummary', () => {
  it('computes sales, cashIn, adjustments, dues, new customers, and top products for 2026-12-12', () => {
    seedReportFixture();
    const s = getDailySummary(db, '2026-12-12');
    expect(s.creditSalesPaise).toBe(25_000);
    expect(s.creditSalesCount).toBe(1);
    expect(s.cashSalesPaise).toBe(5_000);
    expect(s.cashSalesCount).toBe(1);
    expect(s.collectedPaise).toBe(10_000);
    expect(s.collectedCount).toBe(1);
    expect(s.adjustmentsPaise).toBe(2_000);
    expect(s.adjustmentsCount).toBe(1);
    expect(s.cashIn).toEqual({ cashPaise: 5_000, upiPaise: 10_000, otherPaise: 0, totalPaise: 15_000 });
    expect(s.netDueChangePaise).toBe(17_000);
    expect(s.dueAtEndPaise).toBe(24_000);
    expect(s.newCustomers).toBe(1);
    expect(s.topProducts.map((p) => ({ name: p.name, amountPaise: p.amountPaise }))).toEqual([
      { name: 'Toor Dal', amountPaise: 12_600 },
      { name: 'Sona Masoori Rice', amountPaise: 12_400 },
      { name: 'Sugar', amountPaise: 5_000 },
    ]);
  });

  it('computes earlier day and empty day correctly', () => {
    seedReportFixture();
    const prev = getDailySummary(db, '2026-12-11');
    expect(prev.creditSalesPaise).toBe(7_000);
    expect(prev.dueAtEndPaise).toBe(7_000);

    const empty = getDailySummary(db, '2026-12-01');
    expect(empty.creditSalesPaise).toBe(0);
    expect(empty.cashSalesPaise).toBe(0);
    expect(empty.collectedPaise).toBe(0);
    expect(empty.cashIn).toEqual({ cashPaise: 0, upiPaise: 0, otherPaise: 0, totalPaise: 0 });
    expect(empty.dueAtEndPaise).toBe(0);
    expect(empty.topProducts).toEqual([]);
  });
});

describe('getMonthlySummary', () => {
  it('computes month totals, per-day series, opening/closing dues, and top debtors', () => {
    seedReportFixture();
    // Archived and merged customers must be excluded from topDebtors.
    insertCustomerRow(db, { id: 'c3', name: 'Archived Debtor', balancePaise: 99_000, archived: true });
    insertCustomerRow(db, { id: 'c4', name: 'Merged Debtor', balancePaise: 88_000, mergedIntoId: 'c1' });

    const m = getMonthlySummary(db, '2026-12');
    expect(m.days).toHaveLength(31);
    expect(m.days[10]).toEqual({ dayKey: '2026-12-11', creditSalesPaise: 7_000, cashSalesPaise: 0, collectedPaise: 0 });
    expect(m.days[11]).toEqual({ dayKey: '2026-12-12', creditSalesPaise: 25_000, cashSalesPaise: 5_000, collectedPaise: 10_000 });
    expect(m.dueAtStartPaise).toBe(0);
    expect(m.dueAtEndPaise).toBe(24_000);
    expect(m.newCustomers).toBe(1);
    expect(m.topDebtors).toEqual([
      { customerId: 'c1', name: 'Ramesh Kulkarni', balancePaise: 15_000 },
      { customerId: 'c2', name: 'Lakshmi Hiremath', balancePaise: 9_000 },
    ]);
  });
});
