// S03 (plan.md 7.3 row 3): last unit sold on two devices offline, causing negative stock and an oversell alert.
import { WALKIN_CUSTOMER_ID } from '@khata/core';
import type { Scenario } from '../harness/types';
import { must, openConflicts } from './util';

export const s03: Scenario = {
  id: 'S03',
  title: 'Last unit sold on two devices offline',
  async run(h) {
    const a = await h.newDevice('Counter 1');
    const b = await h.newDevice('Counter 2');
    const devices = [a, b];

    // Shared start: 1 pc of Sunflower Oil 1L and one credit customer.
    const oilId = must(
      a.cmd.createProduct({ name: 'Sunflower Oil 1L', unit: 'pcs', pricePaise: 15_500, lowStockMilli: 2_000, openingStockMilli: 1_000 }),
      'create oil product',
    ).productId;
    const customerId = must(a.cmd.createCustomer({ name: 'Meena Kumari', phone: '9000000031' }), 'create customer').customerId;
    await h.syncAll(devices);

    // Offline: Counter 1 sells 1 pc on credit; Counter 2 sells 1 pc to a walk-in cash customer.
    a.offline();
    b.offline();
    const creditSaleId = must(
      a.cmd.recordSale({ customerId, lines: [{ productId: oilId, qtyMilli: 1_000, unitPricePaise: 15_500 }] }),
      'credit sale of 1 pc',
    ).entryId;
    const cashSaleId = must(
      b.cmd.recordSale({ customerId: WALKIN_CUSTOMER_ID, lines: [{ productId: oilId, qtyMilli: 1_000, unitPricePaise: 15_500 }], paidMethod: 'cash' }),
      'walk-in sale of 1 pc',
    ).entryId;
    h.log('Offline: both counters sold the last 1 pc of Sunflower Oil 1L');

    // Converge: both sales stay active, stock becomes -1, and one oversell conflict opens.
    a.online();
    b.online();
    await h.syncAll(devices);
    await h.assertConverged(devices);

    for (const d of devices) {
      const product = d.q.product(oilId);
      h.expectEqual(product?.stockMilli, -1_000, `${d.name}: stock is -1`);
      h.expectEqual(product?.isNegative, true, `${d.name}: product marked negative stock`);
      h.expectEqual(d.q.entry(creditSaleId)?.status, 'active', `${d.name}: credit sale active`);
      h.expectEqual(d.q.entry(cashSaleId)?.status, 'active', `${d.name}: walk-in sale active`);
      const oversells = openConflicts(d, 'oversell').filter((c) => c.productId === oilId);
      h.expectEqual(oversells.length, 1, `${d.name}: one oversell conflict`);
    }

    // Counter 1 restocks +5 pcs and acknowledges the oversell alert.
    const conflictId = openConflicts(a, 'oversell').find((c) => c.productId === oilId)!.id;
    must(a.cmd.adjustStock({ productId: oilId, mode: 'delta', valueMilli: 5_000, reason: 'restock', note: 'Morning delivery' }), 'restock +5');
    must(a.cmd.resolveConflict({ conflictId, action: 'accept' }), 'acknowledge oversell');
    await h.syncAll(devices);
    await h.assertConverged(devices);

    for (const d of devices) {
      h.expectEqual(d.q.product(oilId)?.stockMilli, 4_000, `${d.name}: stock is +4 pcs after restock`);
      h.expectEqual(d.q.conflict(conflictId)?.status, 'resolved', `${d.name}: oversell conflict resolved`);
    }
    h.expectEqual((await h.serverSummary()).counts.openConflicts, 0, 'open conflicts on server after resolve');
  },
};
