// S07 (plan.md 7.3 row 7): the server applied a batch but the answer (ack) was lost, as when the app is killed
// mid-sync or the network drops on the way back. The phone retries and the server dedupes by op id.
// GOLDEN EXAMPLE for Track D (D11): shows the sync-level tools: d.dropNextAck(), d.sync() results, d.pendingOps(),
// d.replayLastBatch(mode) and h.serverSummary(). See s05-stale-adjustment.ts for the general pattern.
import { must } from '../harness/helpers';
import type { Scenario } from '../harness/types';

export const s07: Scenario = {
  id: 'S07',
  title: 'Server applied a batch but the ack was lost',
  async run(h) {
    const a = await h.newDevice('Counter 1');
    const b = await h.newDevice('Counter 2');
    const devices = [a, b];

    // Shared start: one customer with a ₹500 sale (5 x ₹100).
    const customerId = must(a.cmd.createCustomer({ name: 'Imran Shaikh', phone: '9000000071' }), 'create customer').customerId;
    const dal = must(a.cmd.createProduct({ name: 'Toor Dal 1kg', unit: 'pcs', pricePaise: 10_000, lowStockMilli: 1_000, openingStockMilli: 20_000 }), 'create product').productId;
    must(a.cmd.recordSale({ customerId, lines: [{ productId: dal, qtyMilli: 5_000, unitPricePaise: 10_000 }] }), 'sale of ₹500');
    await h.syncAll(devices);
    const before = await h.serverSummary();

    // Two payments on Counter 1, then a push whose answer is lost: the server stores both, the phone does not know.
    must(a.cmd.recordPayment({ customerId, amountPaise: 20_000, method: 'cash' }), 'payment of ₹200');
    must(a.cmd.recordPayment({ customerId, amountPaise: 10_000, method: 'upi' }), 'payment of ₹100');
    a.dropNextAck();
    const lost = await a.sync();
    h.expectEqual({ ok: lost.ok, error: lost.error }, { ok: false, error: 'ack_lost' }, 'first push: answer lost');
    h.expectEqual(a.pendingOps().length, 2, 'both payments still pending on Counter 1');
    // Compare op counts, not seq arithmetic: server seqs are global across shops, so on a live server another
    // shop's ops can take the seqs in between.
    const afterLost = await h.serverSummary();
    h.expectEqual(afterLost.counts.ops, before.counts.ops + 2, 'the server applied both payments anyway');
    h.log('Ack lost: server has the 2 payments, Counter 1 still shows them pending');

    // Retry: the same op ids go out in a new batch; the server answers "duplicate" with the original seqs.
    const retry = await a.sync();
    h.expectEqual({ ok: retry.ok, pushed: retry.pushed, applied: retry.applied, duplicates: retry.duplicates }, { ok: true, pushed: 2, applied: 0, duplicates: 2 }, 'retry result');
    h.expectEqual(a.pendingOps().length, 0, 'nothing pending after the retry');
    const history = a.q.audit({ category: 'sync', limit: 20 }).map((x) => x.summary);
    h.expect(history.some((s) => s.includes('2 already on server')), `sync history says "2 already on server": ${JSON.stringify(history)}`);

    // Replaying the stored batch (same batch id) returns the stored answer; as a new batch, every op is a duplicate.
    // Either way the seqs are the ones given on the lost push (after `before`, up to `afterLost`) and the server
    // stores nothing new.
    const same = await a.replayLastBatch('same_batch');
    const seqs = same.results.map((r) => r.serverSeq ?? 0);
    h.expect(same.replayed, 'same batch replay returns the stored answer (replayed: true)');
    h.expect(seqs.length === 2 && seqs[0] !== seqs[1] && seqs.every((s) => s > before.maxSeq && s <= afterLost.maxSeq), `seqs from the lost push: ${JSON.stringify(seqs)}`);
    const fresh = await a.replayLastBatch('new_batch');
    h.expectEqual(
      { replayed: fresh.replayed, statuses: fresh.results.map((r) => r.status), seqs: fresh.results.map((r) => r.serverSeq) },
      { replayed: false, statuses: ['duplicate', 'duplicate'], seqs },
      'new batch replay',
    );

    // Everyone converges; each payment counted once: ₹500 - ₹200 - ₹100 = ₹200.
    await h.syncAll(devices);
    await h.assertConverged(devices);
    const summary = await h.serverSummary();
    h.expectEqual(summary.counts.ops, afterLost.counts.ops, 'no op stored twice on the server');
    h.expect(summary.counts.duplicatesSeen >= 4, `server counted the duplicates (retry 2 + new batch 2): ${summary.counts.duplicatesSeen}`);
    for (const d of devices) h.expectEqual(d.q.customer(customerId)?.balancePaise, 20_000, `${d.name}: balance`);
  },
};
