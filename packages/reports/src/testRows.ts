// Row-insert helpers for report tests: fill every NOT NULL column with a default so tests stay short.
// Used with createTestDb() from @khata/core/testing. Track D adds insertLineRow etc. here.
import { normalizeName, type SqlDb, type Unit } from '@khata/core';

export function insertCustomerRow(
  db: SqlDb,
  p: { id: string; name?: string; phone?: string | null; balancePaise?: number; createdAt?: number; archived?: boolean; mergedIntoId?: string | null },
): void {
  const name = p.name ?? `Customer ${p.id}`;
  db.run(
    `INSERT INTO customers (id, name, name_norm, phone, note, credit_limit_paise, archived, merged_into_id, balance_paise,
      total_credit_paise, total_paid_paise, last_activity_at, created_at, created_hlc, created_by_device, updated_hlc)
     VALUES (?, ?, ?, ?, NULL, NULL, ?, ?, ?, 0, 0, NULL, ?, 'h', 'd000000001', 'h')`,
    [p.id, name, normalizeName(name), p.phone ?? null, p.archived ? 1 : 0, p.mergedIntoId ?? null, p.balancePaise ?? 0, p.createdAt ?? 0],
  );
}

export function insertEntryRow(
  db: SqlDb,
  p: {
    id: string;
    customerId: string;
    kind?: 'sale' | 'payment' | 'adjustment';
    amountPaise: number;
    status?: 'active' | 'voided' | 'superseded' | 'conflict_voided' | 'conflict_superseded';
    dayKey: string;
    method?: 'cash' | 'upi' | 'other' | null;
    wallTime?: number;
  },
): void {
  db.run(
    `INSERT INTO entries (id, customer_id, kind, amount_paise, status, replaces_id, root_id, method, note, reason, hlc, wall_time, day_key, device_id, op_id, item_count)
     VALUES (?, ?, ?, ?, ?, NULL, ?, ?, NULL, NULL, 'h', ?, ?, 'd000000001', ?, 0)`,
    [p.id, p.customerId, p.kind ?? 'sale', p.amountPaise, p.status ?? 'active', p.id, p.method ?? null, p.wallTime ?? 0, p.dayKey, `op-${p.id}`],
  );
}

export function insertLineRow(
  db: SqlDb,
  p: {
    entryId: string;
    lineNo?: number;
    productId: string;
    name: string;
    unit?: Unit;
    qtyMilli: number;
    unitPricePaise?: number;
    lineTotalPaise: number;
  },
): void {
  const unitPrice = p.unitPricePaise ?? Math.round((p.lineTotalPaise * 1000) / p.qtyMilli);
  db.run(
    `INSERT INTO entry_lines (entry_id, line_no, product_id, name, unit, qty_milli, unit_price_paise, line_total_paise)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [p.entryId, p.lineNo ?? 1, p.productId, p.name, p.unit ?? 'pcs', p.qtyMilli, unitPrice, p.lineTotalPaise],
  );
}
