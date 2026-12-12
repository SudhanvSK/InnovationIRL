// S05 (plan.md 7.3 row 5): a balance adjustment made offline against a stale balance.
// GOLDEN EXAMPLE for Track D (D11). To add a scenario: copy this file to sNN-<short-name>.ts, rename the export
// (s05 -> sNN), set id and title, rewrite the steps, and add it to the array in ./index.ts (sorted by id).
//
// The pattern every scenario follows:
//   1. Make the devices:        const a = await h.newDevice('Counter 1')   (each scenario gets its own empty shop)
//   2. Set up shared data on one device and h.syncAll so every device starts from the same state.
//   3. Take devices offline (d.offline()), make the concurrent changes with d.cmd.* (check every Result with must).
//   4. Bring them back (d.online()), h.syncAll, then h.assertConverged (same checksum on all devices and the server).
//   5. Check the expected outcome from plan 7.3 on EVERY device with h.expect / h.expectEqual.
//   6. Resolve the conflict the way the merchant would, sync, and assert convergence again.
// Rules: money is integer paise (₹800 = 80_000); synthetic phones only (9000000001 to 9000000099); no real names in
// h.log lines; never change an expectation to make a scenario pass: report the engine difference to Track A.
import { formatPaise } from '@khata/core';
import { must, openConflicts } from '../harness/helpers';
import type { Scenario } from '../harness/types';

export const s05: Scenario = {
  id: 'S05',
  title: 'Balance adjusted offline against a stale balance',
  async run(h) {
    // 1. Two counters of the same shop.
    const a = await h.newDevice('Counter 1');
    const b = await h.newDevice('Counter 2');
    const devices = [a, b];

    // 2. Shared start: a customer who owes ₹800 (16 x ₹50), known to both counters.
    const customerId = must(a.cmd.createCustomer({ name: 'Lakshmi Devi', phone: '9000000051' }), 'create customer').customerId;
    const sugar = must(a.cmd.createProduct({ name: 'Sugar 1kg', unit: 'pcs', pricePaise: 5_000, lowStockMilli: 2_000, openingStockMilli: 50_000 }), 'create product').productId;
    must(a.cmd.recordSale({ customerId, lines: [{ productId: sugar, qtyMilli: 16_000, unitPricePaise: 5_000 }] }), 'sale of ₹800');
    await h.syncAll(devices);
    h.expectEqual(b.q.customer(customerId)?.balancePaise, 80_000, 'Counter 2 sees ₹800 before going offline');

    // 3. Both offline. Counter 1 sets the balance to ₹1,000 (it sees ₹800, so it stores delta +₹200);
    //    at the same time Counter 2 sells ₹300 more (6 x ₹50), which Counter 1 has not seen.
    a.offline();
    b.offline();
    const adjustmentId = must(a.cmd.adjustBalance({ customerId, targetBalancePaise: 100_000, reason: 'Counted with customer' }), 'adjust to ₹1,000').entryId;
    must(b.cmd.recordSale({ customerId, lines: [{ productId: sugar, qtyMilli: 6_000, unitPricePaise: 5_000 }] }), 'sale of ₹300');
    h.expectEqual(a.q.customer(customerId)?.balancePaise, 100_000, 'Counter 1 alone shows ₹1,000');
    h.expectEqual(b.q.customer(customerId)?.balancePaise, 110_000, 'Counter 2 alone shows ₹1,100');
    h.log('Offline: Counter 1 set the balance to ₹1,000, Counter 2 sold ₹300');

    // 4. Back online: everyone converges.
    a.online();
    b.online();
    await h.syncAll(devices);
    await h.assertConverged(devices);

    // 5. Plan 7.3 row 5: the adjustment applies as a delta, so the concurrent sale survives: 800 + 200 + 300 = ₹1,300.
    //    Both counters show one open stale_adjustment card offering "Keep ₹1,300" or "Make it ₹1,000".
    const conflictId = `stale_adjustment:${adjustmentId}`;
    for (const d of devices) {
      h.expectEqual(d.q.customer(customerId)?.balancePaise, 130_000, `${d.name}: balance after sync`);
      const open = openConflicts(d, 'stale_adjustment');
      h.expectEqual(open.map((c) => c.id), [conflictId], `${d.name}: open stale_adjustment conflicts`);
      const card = open[0];
      h.expect(!!card && card.description.includes('Counter 1') && card.description.includes('Counter 2'), `${d.name}: the card names both counters: ${card?.description}`);
      h.expectEqual(card?.actions.map((x) => x.label), [`Keep ${formatPaise(130_000)}`, `Make it ${formatPaise(100_000)}`], `${d.name}: card buttons`);
    }
    h.expectEqual((await h.serverSummary()).counts.openConflicts, 1, 'open conflicts on the server');

    // 6. Counter 2 taps "Make it ₹1,000": a new adjustment of -₹300 plus the resolution, both synced as ops.
    must(b.cmd.resolveConflict({ conflictId, action: 'apply_alternative' }), 'resolve with "Make it ₹1,000"');
    await h.syncAll(devices);
    await h.assertConverged(devices);
    for (const d of devices) {
      h.expectEqual(d.q.customer(customerId)?.balancePaise, 100_000, `${d.name}: balance after "Make it ₹1,000"`);
      h.expectEqual(d.q.conflict(conflictId)?.status, 'resolved', `${d.name}: conflict status`);
    }
    h.expectEqual((await h.serverSummary()).counts.openConflicts, 0, 'open conflicts on the server after resolving');
  },
};
