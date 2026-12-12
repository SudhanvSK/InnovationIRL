// S02 (plan.md 7.3 row 2): same entry corrected on one device and voided on another offline.
import type { Scenario } from '../harness/types';
import { must, openConflicts } from './util';

export const s02: Scenario = {
  id: 'S02',
  title: 'Sale corrected on one device and voided on another',
  async run(h) {
    const a = await h.newDevice('Counter 1');
    const b = await h.newDevice('Counter 2');
    const devices = [a, b];

    // Shared start: customer, Toor Dal (10 kg opening stock), and a 2 kg sale.
    const customerId = must(a.cmd.createCustomer({ name: 'Suresh Nair', phone: '9000000021' }), 'create customer').customerId;
    const dalId = must(a.cmd.createProduct({ name: 'Toor Dal', unit: 'kg', pricePaise: 16_500, lowStockMilli: 2_000, openingStockMilli: 10_000 }), 'create product').productId;
    const saleId = must(a.cmd.recordSale({ customerId, lines: [{ productId: dalId, qtyMilli: 2_000, unitPricePaise: 16_500 }] }), '2 kg sale').entryId;
    await h.syncAll(devices);

    // Offline: Counter 1 corrects to 3 kg while Counter 2 voids the original sale.
    a.offline();
    b.offline();
    const { newEntryId } = must(
      a.cmd.correctEntry({ entryId: saleId, reason: 'Wrong quantity', sale: { lines: [{ productId: dalId, qtyMilli: 3_000, unitPricePaise: 16_500 }] } }),
      'correct sale to 3 kg',
    );
    must(b.cmd.voidEntry({ entryId: saleId, reason: 'Entered by mistake' }), 'void original sale');
    h.log('Offline: Counter 1 corrected sale to 3 kg, Counter 2 voided original sale');

    // Back online: void wins, replacement becomes conflict_voided, stock and balance return to pre-sale state.
    a.online();
    b.online();
    await h.syncAll(devices);
    await h.assertConverged(devices);

    const conflictId = `void_vs_correct:${saleId}`;
    for (const d of devices) {
      h.expectEqual(d.q.entry(saleId)?.status, 'voided', `${d.name}: original sale status`);
      h.expectEqual(d.q.entry(newEntryId)?.status, 'conflict_voided', `${d.name}: correction status`);
      h.expectEqual(d.q.customer(customerId)?.balancePaise, 0, `${d.name}: balance excludes both versions`);
      h.expectEqual(d.q.product(dalId)?.stockMilli, 10_000, `${d.name}: stock restored to 10 kg`);
      const open = openConflicts(d, 'void_vs_correct');
      h.expectEqual(open.map((c) => c.id), [conflictId], `${d.name}: open void_vs_correct conflict`);
    }

    // Counter 2 accepts the void; both counters converge with balance still 0.
    must(b.cmd.resolveConflict({ conflictId, action: 'accept' }), 'accept void');
    await h.syncAll(devices);
    await h.assertConverged(devices);

    for (const d of devices) {
      h.expectEqual(d.q.conflict(conflictId)?.status, 'resolved', `${d.name}: conflict resolved`);
      h.expectEqual(d.q.customer(customerId)?.balancePaise, 0, `${d.name}: balance stays 0`);
    }
    h.expectEqual((await h.serverSummary()).counts.openConflicts, 0, 'open conflicts on server after resolve');
  },
};
