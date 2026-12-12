// S04 (plan.md 7.3 row 4): same real-world payment recorded on two counters offline.
import type { Scenario } from '../harness/types';
import { must, openConflicts } from './util';

export const s04: Scenario = {
  id: 'S04',
  title: 'Same payment recorded on two counters offline',
  async run(h) {
    const a = await h.newDevice('Counter 1');
    const b = await h.newDevice('Counter 2');
    const devices = [a, b];

    // Shared start: Lakshmi owes ₹1,000 from one credit sale.
    const customerId = must(a.cmd.createCustomer({ name: 'Lakshmi', phone: '9000000041' }), 'create customer').customerId;
    const riceId = must(a.cmd.createProduct({ name: 'Sona Masoori Rice', unit: 'kg', pricePaise: 5_000, lowStockMilli: 2_000, openingStockMilli: 50_000 }), 'create rice').productId;
    must(a.cmd.recordSale({ customerId, lines: [{ productId: riceId, qtyMilli: 20_000, unitPricePaise: 5_000 }] }), '₹1,000 sale');
    await h.syncAll(devices);

    // Offline: both counters record the ₹500 payment with different methods.
    a.offline();
    b.offline();
    const payAId = must(a.cmd.recordPayment({ customerId, amountPaise: 50_000, method: 'cash' }), 'Counter 1 payment ₹500').entryId;
    const payBId = must(b.cmd.recordPayment({ customerId, amountPaise: 50_000, method: 'upi' }), 'Counter 2 payment ₹500').entryId;
    h.log('Offline: both counters recorded ₹500 payment for the same customer');

    // Reconnect: both kept (balance 0) and one duplicate_payment conflict flags the pair.
    a.online();
    b.online();
    await h.syncAll(devices);
    await h.assertConverged(devices);

    for (const d of devices) {
      h.expectEqual(d.q.customer(customerId)?.balancePaise, 0, `${d.name}: both payments kept temporarily`);
      h.expectEqual(d.q.entry(payAId)?.status, 'active', `${d.name}: Counter 1 payment active`);
      h.expectEqual(d.q.entry(payBId)?.status, 'active', `${d.name}: Counter 2 payment active`);
      const dups = openConflicts(d, 'duplicate_payment').filter((c) => c.customerId === customerId);
      h.expectEqual(dups.length, 1, `${d.name}: one duplicate_payment conflict`);
    }

    // Merchant chooses "Void the second one" (apply_alternative).
    const conflictId = openConflicts(a, 'duplicate_payment')[0]!.id;
    must(a.cmd.resolveConflict({ conflictId, action: 'apply_alternative' }), 'void second payment');
    await h.syncAll(devices);
    await h.assertConverged(devices);

    for (const d of devices) {
      h.expectEqual(d.q.customer(customerId)?.balancePaise, 50_000, `${d.name}: balance restored to ₹500`);
      const statuses = [d.q.entry(payAId)?.status, d.q.entry(payBId)?.status];
      h.expectEqual(statuses.filter((s) => s === 'voided').length, 1, `${d.name}: exactly one payment voided`);
      h.expectEqual(statuses.filter((s) => s === 'active').length, 1, `${d.name}: exactly one payment active`);
      h.expectEqual(openConflicts(d, 'duplicate_payment'), [], `${d.name}: duplicate_payment conflict closed`);
      const c = d.q.conflict(conflictId);
      h.expect(c === null || c.status === 'resolved', `${d.name}: conflict resolved or cleared after void`);
    }
    h.expectEqual((await h.serverSummary()).counts.openConflicts, 0, 'open conflicts on server after resolve');
  },
};
