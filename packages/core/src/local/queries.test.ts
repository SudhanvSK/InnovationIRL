// GOLDEN QUERY TEST: create a test DB, insert projection rows directly, call the query, check the view items.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestDb } from '../testing';
import { WALKIN_CUSTOMER_ID } from '../model/primitives';
import { normalizeName } from '../lib/text';
import { listCustomers } from './queries';
import { insertDevFixtures } from './devFixtures';
import type { SqlDb } from './sqlDb';

type Db = SqlDb & { close(): void };

function insertCustomer(db: SqlDb, p: { id: string; name: string; phone?: string | null; balance?: number; last?: number | null; archived?: boolean; mergedInto?: string | null; limit?: number | null }): void {
  db.run(
    `INSERT INTO customers (id, name, name_norm, phone, note, credit_limit_paise, archived, merged_into_id, balance_paise,
      total_credit_paise, total_paid_paise, last_activity_at, created_at, created_hlc, created_by_device, updated_hlc)
     VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, 0, 0, ?, 0, 'h', 'd000000001', 'h')`,
    [p.id, p.name, normalizeName(p.name), p.phone ?? null, p.limit ?? null, p.archived ? 1 : 0, p.mergedInto ?? null, p.balance ?? 0, p.last ?? null],
  );
}

let db: Db;
beforeEach(() => {
  db = createTestDb();
  insertCustomer(db, { id: WALKIN_CUSTOMER_ID, name: 'Walk-in / cash' });
  insertCustomer(db, { id: 'c1', name: 'Ramesh Kumar', phone: '9000000001', balance: 80_000, last: 300, limit: 50_000 });
  insertCustomer(db, { id: 'c2', name: 'Lakshmi Devi', phone: '9000000002', balance: 120_000, last: 100 });
  insertCustomer(db, { id: 'c3', name: 'Abdul Rahman', phone: null, balance: 0, last: null });
  insertCustomer(db, { id: 'c4', name: 'Old Customer', archived: true });
  insertCustomer(db, { id: 'c5', name: 'Ramesh K', mergedInto: 'c1' });
});
afterEach(() => db.close());

describe('listCustomers', () => {
  it('sorts by name and hides walk-in, archived and merged customers', () => {
    expect(listCustomers(db).map((c) => c.id)).toEqual(['c3', 'c2', 'c1']);
  });

  it('includes archived customers when asked', () => {
    expect(listCustomers(db, { includeArchived: true }).map((c) => c.id)).toEqual(['c3', 'c2', 'c4', 'c1']);
  });

  it('searches by name, case-insensitive', () => {
    expect(listCustomers(db, { search: '  RAMESH ' }).map((c) => c.id)).toEqual(['c1']);
  });

  it('searches by phone digits', () => {
    expect(listCustomers(db, { search: '0000002' }).map((c) => c.id)).toEqual(['c2']);
  });

  it('treats % and _ in the search as plain text', () => {
    expect(listCustomers(db, { search: '%' })).toEqual([]);
  });

  it('sorts by balance and by recent activity', () => {
    expect(listCustomers(db, { sort: 'balance' }).map((c) => c.id)).toEqual(['c2', 'c1', 'c3']);
    expect(listCustomers(db, { sort: 'recent' }).map((c) => c.id)).toEqual(['c1', 'c2', 'c3']);
  });

  it('maps rows to CustomerListItem', () => {
    const ramesh = listCustomers(db, { search: 'ramesh' })[0];
    expect(ramesh).toEqual({
      id: 'c1',
      name: 'Ramesh Kumar',
      phone: '9000000001',
      balancePaise: 80_000,
      lastActivityAt: 300,
      archived: false,
      mergedIntoId: null,
      hasOpenConflict: false,
      overLimit: true,
    });
  });

  it('flags customers with an open conflict', () => {
    db.run(`INSERT INTO conflicts (id, kind, customer_id, product_id, detected_hlc, detected_at, detail) VALUES ('k1', 'field', 'c2', NULL, 'h', 0, '{}')`);
    expect(listCustomers(db, { search: 'lakshmi' })[0]?.hasOpenConflict).toBe(true);
    db.run(`INSERT INTO resolutions (conflict_id, op_id, action, hlc, device_id, wall_time) VALUES ('k1', 'o1', 'accept', 'h', 'd000000001', 0)`);
    expect(listCustomers(db, { search: 'lakshmi' })[0]?.hasOpenConflict).toBe(false);
  });
});

describe('insertDevFixtures', () => {
  it('fills 5 customers and is idempotent', () => {
    const fresh = createTestDb();
    insertDevFixtures(fresh, Date.UTC(2026, 11, 12, 10));
    insertDevFixtures(fresh, Date.UTC(2026, 11, 12, 10));
    expect(listCustomers(fresh)).toHaveLength(5);
    expect(fresh.get<{ n: number }>('SELECT COUNT(*) AS n FROM entries')?.n).toBe(10);
    fresh.close();
  });
});
