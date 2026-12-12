// S09 (plan.md 7.3 row 9): same customer created on two devices offline, detected and merged cleanly.
import type { Scenario } from '../harness/types';
import { must, openConflicts } from './util';

export const s09: Scenario = {
  id: 'S09',
  title: 'Same customer created on two devices offline',
  async run(h) {
    const a = await h.newDevice('Counter 1');
    const b = await h.newDevice('Counter 2');
    const devices = [a, b];

    // Shared catalog product so both offline counters can record sales.
    const riceId = must(a.cmd.createProduct({ name: 'Rice 1kg', unit: 'kg', pricePaise: 10_000, lowStockMilli: 1_000, openingStockMilli: 50_000 }), 'create rice').productId;
    await h.syncAll(devices);

    // Both counters offline: create the same person with slightly different names and the same phone.
    a.offline();
    b.offline();
    const c1 = must(a.cmd.createCustomer({ name: 'Ramesh K', phone: '9000000011' }), 'Counter 1 create Ramesh').customerId;
    must(a.cmd.recordSale({ customerId: c1, lines: [{ productId: riceId, qtyMilli: 2_000, unitPricePaise: 10_000 }] }), 'Counter 1 ₹200 sale');
    const c2 = must(b.cmd.createCustomer({ name: 'Ramesh Kulkarni', phone: '9000000011' }), 'Counter 2 create Ramesh').customerId;
    must(b.cmd.recordSale({ customerId: c2, lines: [{ productId: riceId, qtyMilli: 3_000, unitPricePaise: 10_000 }] }), 'Counter 2 ₹300 sale');
    h.log('Offline: both counters created a duplicate customer with separate credit sales');

    // Sync: both customers exist and one duplicate_customer conflict is flagged.
    a.online();
    b.online();
    await h.syncAll(devices);
    await h.assertConverged(devices);

    for (const d of devices) {
      const samePhone = d.q.customers({ search: 'Ramesh' }).filter((c) => c.phone === '9000000011');
      h.expectEqual(samePhone.length, 2, `${d.name}: two duplicate customers exist`);
      h.expectEqual(openConflicts(d, 'duplicate_customer').length, 1, `${d.name}: one duplicate_customer conflict`);
    }

    // Counter 1 merges the duplicates via apply_alternative; combined balance is ₹500 on one customer.
    const conflictId = openConflicts(a, 'duplicate_customer')[0]!.id;
    must(a.cmd.resolveConflict({ conflictId, action: 'apply_alternative' }), 'merge duplicate customers');
    await h.syncAll(devices);
    await h.assertConverged(devices);

    for (const d of devices) {
      const rameshList = d.q.customers({ search: 'Ramesh' });
      h.expectEqual(rameshList.length, 1, `${d.name}: one merged Ramesh customer`);
      h.expectEqual(rameshList[0]?.balancePaise, 50_000, `${d.name}: combined balance is ₹500`);
      h.expectEqual(openConflicts(d, 'duplicate_customer'), [], `${d.name}: duplicate_customer conflict closed`);
      const c = d.q.conflict(conflictId);
      h.expect(c === null || c.status === 'resolved', `${d.name}: conflict resolved on ${d.name}`);
    }
    h.expectEqual((await h.serverSummary()).counts.openConflicts, 0, 'open conflicts on server after merge');
  },
};
