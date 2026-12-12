// Test support for the sync tests (not used by the app): a shop with devices, and a per-device op maker.
import { buildOp, formatHlc, lineTotalOf, sha256Hex, uuidv7, type OpOf, type OpType, type PayloadOf } from '@khata/core';
import { openServerDb, type ServerDb } from '../db/db';

export const T0 = Date.UTC(2026, 11, 12, 6, 0, 0);

export function testDb(): ServerDb {
  return openServerDb(':memory:');
}

export function addShop(db: ServerDb, shopId: string, code: string): void {
  db.run('INSERT INTO shops (id, code, name, join_secret_hash, allow_simulation, created_at) VALUES (?, ?, ?, ?, 1, ?)', [shopId, code, `Shop ${code}`, 'x', T0]);
}

/** Inserts a device row; returns its bearer token. */
export function addDevice(db: ServerDb, shopId: string, deviceId: string, name: string, opts: { revoked?: boolean; createdAt?: number } = {}): string {
  const token = `token-${deviceId}`;
  db.run('INSERT INTO devices (id, shop_id, name, token_hash, is_simulator, created_at, revoked_at) VALUES (?, ?, ?, ?, 0, ?, ?)', [
    deviceId,
    shopId,
    name,
    sha256Hex(token),
    opts.createdAt ?? T0,
    opts.revoked ? T0 + 1 : null,
  ]);
  return token;
}

/** Ops of one device with increasing HLCs (1 s apart). knownSeq is what the device has pulled so far. */
export function opMaker(deviceId: string, start = T0) {
  let t = start;
  let knownSeq = 0;
  const make = <T extends OpType>(type: T, payload: PayloadOf<T>): OpOf<T> => {
    t += 1000;
    return buildOp(type, payload, { deviceId, hlc: formatHlc(t, 0, deviceId), wallTime: t, knownSeq });
  };
  const line = (productId: string, qtyMilli: number, unitPricePaise: number) => ({
    productId,
    name: 'Rice 1kg',
    unit: 'pcs' as const,
    qtyMilli,
    unitPricePaise,
    lineTotalPaise: lineTotalOf(qtyMilli, unitPricePaise),
  });
  return {
    deviceId,
    setKnownSeq(n: number) {
      knownSeq = n;
    },
    customer(name = 'Test Customer', phone: string | null = null) {
      return make('customer.create', { customerId: uuidv7(t), name, phone, note: null, creditLimitPaise: null });
    },
    editPhone(customerId: string, phone: string, prev: string | null = null) {
      return make('customer.update', { customerId, set: { phone }, prev: { phone: prev } });
    },
    product(pricePaise = 5000) {
      return make('product.create', { productId: uuidv7(t), name: 'Rice 1kg', unit: 'pcs', pricePaise, lowStockMilli: 0, category: null, openingStockMilli: 10000 });
    },
    sale(customerId: string, productId: string, qtyMilli = 1000, unitPricePaise = 5000) {
      const l = line(productId, qtyMilli, unitPricePaise);
      return make('sale.create', { entryId: uuidv7(t), customerId, lines: [l], totalPaise: l.lineTotalPaise, note: null, balanceBeforePaise: 0 });
    },
    payment(customerId: string, amountPaise: number) {
      return make('payment.create', { entryId: uuidv7(t), customerId, amountPaise, method: 'cash', note: null, balanceBeforePaise: 0 });
    },
    voidEntry(targetEntryId: string, customerId: string) {
      return make('entry.void', { targetEntryId, customerId, reason: 'Entered by mistake' });
    },
  };
}

export function countRows(db: ServerDb, table: 'ops' | 'op_receipts' | 'batches'): number {
  return db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)?.n ?? 0;
}
