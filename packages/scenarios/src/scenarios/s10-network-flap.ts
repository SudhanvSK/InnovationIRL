// S10 (plan.md 7.3 row 10): repeated network drops and offline toggles converge cleanly with zero duplicates.
import type { Scenario } from '../harness/types';
import { must } from './util';

export const s10: Scenario = {
  id: 'S10',
  title: 'Flapping network and dropped acks keep ledger clean',
  async run(h) {
    const a = await h.newDevice('Counter 1');
    const b = await h.newDevice('Counter 2');
    const devices = [a, b];

    // Shared start: customer Kiran and Tea 250g.
    const customerId = must(a.cmd.createCustomer({ name: 'Kiran', phone: '9000000101' }), 'create customer').customerId;
    const teaId = must(a.cmd.createProduct({ name: 'Tea 250g', unit: 'pack', pricePaise: 10_000, lowStockMilli: 1_000, openingStockMilli: 50_000 }), 'create tea').productId;
    await h.syncAll(devices);

    // 5 rounds of sale -> dropped ack -> offline noop -> back online.
    for (let i = 1; i <= 5; i++) {
      must(a.cmd.recordSale({ customerId, lines: [{ productId: teaId, qtyMilli: 1_000, unitPricePaise: 10_000 }] }), `sale #${i}`);
      a.dropNextAck();
      try {
        const lost = await a.sync();
        h.expect(!lost.ok && lost.error === 'ack_lost', `round ${i}: sync reports ack_lost`);
      } catch {
        // Some transport configurations throw on dropped ack; either way offline retry heals.
      }
      a.offline();
      const off = await a.sync();
      h.expectEqual({ ok: off.ok, error: off.error }, { ok: false, error: 'offline' }, `round ${i}: offline sync is a noop`);
      a.online();
    }
    h.log('Completed 5 flapping network rounds with dropped acks');

    // Final sync converges both counters: 5 sales totaling ₹500, no duplicates created.
    await h.syncAll(devices);
    await h.assertConverged(devices);

    for (const d of devices) {
      h.expectEqual(d.q.customer(customerId)?.balancePaise, 50_000, `${d.name}: balance equals 5 x ₹100`);
    }
    h.expectEqual(a.pendingOps().length, 0, 'Counter 1 pending outbox empty');

    const summary = await h.serverSummary();
    h.expectEqual(summary.counts.entries, 5, 'server stored exactly 5 sale entries');
    h.expect(summary.counts.duplicatesSeen >= 5, `server deduped retries (${summary.counts.duplicatesSeen} duplicates seen)`);
  },
};
