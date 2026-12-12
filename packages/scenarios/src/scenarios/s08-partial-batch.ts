// S08 (plan.md 7.3 row 8): partial batch failure accepts valid ops, rejects invalid and dependent ops cleanly.
import { uuidv7, type OpOf } from '@khata/core';
import type { Scenario } from '../harness/types';
import { must } from './util';

export const s08: Scenario = {
  id: 'S08',
  title: 'Partial batch accepts valid ops and rejects bad ops',
  async run(h) {
    const a = await h.newDevice('Counter 1');
    const b = await h.newDevice('Counter 2');
    const devices = [a, b];

    // Shared start: customer Geeta and Sugar.
    const customerId = must(a.cmd.createCustomer({ name: 'Geeta', phone: '9000000081' }), 'create customer').customerId;
    const sugarId = must(a.cmd.createProduct({ name: 'Sugar 1kg', unit: 'kg', pricePaise: 10_000, lowStockMilli: 1_000, openingStockMilli: 20_000 }), 'create sugar').productId;
    await h.syncAll(devices);

    // Record a ₹300 sale and a ₹100 payment on Counter 1, left unsynced.
    must(a.cmd.recordSale({ customerId, lines: [{ productId: sugarId, qtyMilli: 3_000, unitPricePaise: 10_000 }] }), '₹300 sale');
    must(a.cmd.recordPayment({ customerId, amountPaise: 10_000, method: 'cash' }), '₹100 payment');

    const pending = a.pendingOps();
    h.expectEqual(pending.length, 2, 'Counter 1 has 2 pending ops');
    const [sale, pay] = pending;
    if (sale?.type !== 'sale.create' || pay?.type !== 'payment.create') {
      throw new Error('Expected pending [sale.create, payment.create] ops');
    }

    // Interleave three bad ops: malformed sale, invalid empty-name customer Y, and orphan sale referencing Y.
    const y = uuidv7(Date.now());
    const bad1 = { opId: uuidv7(Date.now()), type: 'sale.create', payload: {} };
    const badCreate = {
      opId: uuidv7(Date.now()),
      deviceId: sale.deviceId,
      hlc: sale.hlc,
      wallTime: sale.wallTime,
      knownSeq: sale.knownSeq,
      v: 1 as const,
      type: 'customer.create' as const,
      payload: { customerId: y, name: '', phone: null, note: null, creditLimitPaise: null },
    };
    const orphan: OpOf<'sale.create'> = {
      opId: uuidv7(Date.now()),
      deviceId: sale.deviceId,
      hlc: sale.hlc,
      wallTime: sale.wallTime,
      knownSeq: sale.knownSeq,
      v: 1,
      type: 'sale.create',
      payload: { ...sale.payload, entryId: uuidv7(Date.now()), customerId: y },
    };

    const res = await a.pushRaw([sale, bad1, pay, badCreate, orphan]);
    h.expectEqual(
      res.results.map((r) => [r.status, r.error?.code ?? null]),
      [
        ['applied', null],
        ['rejected', 'INVALID_SCHEMA'],
        ['applied', null],
        ['rejected', 'INVALID_SCHEMA'],
        ['rejected', 'UNKNOWN_REFERENCE'],
      ],
      'mixed batch results',
    );
    h.log('Mixed batch: 2 valid ops applied, 3 invalid/orphan ops rejected');

    // Syncing Counter 1 receives duplicate receipts and acks its pending ops cleanly; both counters converge.
    const synced = await a.sync();
    h.expectEqual({ ok: synced.ok, duplicates: synced.duplicates, pending: a.pendingOps().length }, { ok: true, duplicates: 2, pending: 0 }, 'follow-up sync acks valid ops');
    await h.syncAll(devices);
    await h.assertConverged(devices);

    h.expectEqual(a.pendingOps().length, 0, 'Counter 1 pending outbox empty');
    h.expectEqual(b.q.customer(customerId)?.balancePaise, 20_000, 'Counter 2 balance is ₹200');
    h.expectEqual((await h.serverSummary()).counts.rejected, 3, 'server recorded 3 rejected ops');
  },
};
