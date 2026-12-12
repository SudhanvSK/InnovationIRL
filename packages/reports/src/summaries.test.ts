// GOLDEN REPORT TEST: a test DB, a few rows via the helpers, one assertion per rule.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WALKIN_CUSTOMER_ID, type SqlDb } from '@khata/core';
import { createTestDb } from '@khata/core/testing';
import { getCreditTotalForDay } from './summaries';
import { insertCustomerRow, insertEntryRow } from './testRows';

let db: SqlDb & { close(): void };
beforeEach(() => {
  db = createTestDb();
  insertCustomerRow(db, { id: 'c1', name: 'Ramesh Kulkarni' });
  insertCustomerRow(db, { id: WALKIN_CUSTOMER_ID, name: 'Walk-in / cash' });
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
