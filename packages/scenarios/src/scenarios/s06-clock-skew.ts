// S06 (plan.md 7.3 row 6): device with a clock days behind still orders causally by HLC and creates no false conflicts.
import type { Scenario } from '../harness/types';
import { must } from './util';

const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;

export const s06: Scenario = {
  id: 'S06',
  title: 'Device clock behind still orders causally by HLC',
  async run(h) {
    const a = await h.newDevice('Counter 1');
    const b = await h.newDevice('Counter 2');
    const devices = [a, b];

    // Counter 1 creates Imran and a product; syncAll propagates Counter 1's HLC to Counter 2.
    const customerId = must(a.cmd.createCustomer({ name: 'Imran', phone: '9000000061' }), 'create customer').customerId;
    const flourId = must(a.cmd.createProduct({ name: 'Wheat Flour 1kg', unit: 'kg', pricePaise: 10_000, lowStockMilli: 1_000, openingStockMilli: 20_000 }), 'create product').productId;
    await h.syncAll(devices);

    // Move Counter 2's wall clock 2 days behind, then record a ₹300 sale.
    b.setClockSkew(-TWO_DAYS_MS);
    must(b.cmd.recordSale({ customerId, lines: [{ productId: flourId, qtyMilli: 3_000, unitPricePaise: 10_000 }] }), 'skewed ₹300 sale');
    h.log('Counter 2 recorded ₹300 sale with clock 2 days behind');

    const auditBeforeSync = b.q.audit({ customerId, limit: 20 });
    const createAudit = auditBeforeSync.find((x) => x.action === 'customer.create');
    const saleAudit = auditBeforeSync.find((x) => x.action === 'sale.create');
    h.expect(!!createAudit && !!saleAudit, 'audit has both customer.create and sale.create on Counter 2');
    h.expect(saleAudit!.hlc > createAudit!.hlc, `sale HLC (${saleAudit!.hlc}) > create HLC (${createAudit!.hlc})`);

    await h.syncAll(devices);

    // Counter 1 records a ₹100 payment after seeing the sale; sync and converge with 0 conflicts.
    must(a.cmd.recordPayment({ customerId, amountPaise: 10_000, method: 'cash' }), '₹100 payment');
    await h.syncAll(devices);
    await h.assertConverged(devices);

    const auditAfter = a.q.audit({ customerId, limit: 20 });
    const payAudit = auditAfter.find((x) => x.action === 'payment.create');
    const syncedSaleAudit = auditAfter.find((x) => x.action === 'sale.create');
    h.expect(!!payAudit && !!syncedSaleAudit, 'audit has both payment.create and sale.create after sync');
    h.expect(payAudit!.hlc > syncedSaleAudit!.hlc, `payment HLC (${payAudit!.hlc}) > sale HLC (${syncedSaleAudit!.hlc})`);

    for (const d of devices) {
      h.expectEqual(d.q.customer(customerId)?.balancePaise, 20_000, `${d.name}: balance is ₹200`);
      h.expectEqual(d.q.conflicts('open').length, 0, `${d.name}: no false conflicts`);
    }
  },
};
