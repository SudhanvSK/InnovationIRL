// S01 (plan.md 7.3 row 1): same customer edited concurrently on two devices offline.
import type { Scenario } from '../harness/types';
import { must, openConflicts } from './util';

export const s01: Scenario = {
  id: 'S01',
  title: 'Same customer edited on two devices offline',
  async run(h) {
    const a = await h.newDevice('Counter 1');
    const b = await h.newDevice('Counter 2');
    const devices = [a, b];

    // Shared start: one customer known to both counters.
    const customerId = must(a.cmd.createCustomer({ name: 'Ramesh', phone: '9000000001' }), 'create customer').customerId;
    await h.syncAll(devices);

    // Concurrent offline edits: Counter 1 changes phone, Counter 2 changes phone and note.
    a.offline();
    b.offline();
    must(a.cmd.updateCustomer(customerId, { phone: '9000000002' }), 'Counter 1 update phone');
    must(b.cmd.updateCustomer(customerId, { phone: '9000000003', note: 'Pays on Sundays' }), 'Counter 2 update phone and note');
    h.log('Offline: Counter 1 changed phone, Counter 2 changed phone and note');

    // Reconnect and converge: note merges cleanly; phone picks LWW winner and flags one field conflict.
    a.online();
    b.online();
    await h.syncAll(devices);
    await h.assertConverged(devices);

    const winnerPhone = a.q.customer(customerId)?.phone ?? null;
    h.expect(winnerPhone === '9000000002' || winnerPhone === '9000000003', `phone is one of the two offline edits: ${winnerPhone}`);
    for (const d of devices) {
      const c = d.q.customer(customerId);
      h.expectEqual(c?.note, 'Pays on Sundays', `${d.name}: note survived concurrent edit`);
      h.expectEqual(c?.phone, winnerPhone, `${d.name}: phone converged`);
      const fields = openConflicts(d, 'field').filter((x) => x.customerId === customerId);
      h.expectEqual(fields.length, 1, `${d.name}: one open field conflict`);
      h.expectEqual(fields[0]?.versions.length, 2, `${d.name}: conflict shows both versions`);
    }

    // Resolve by switching to the other phone value; both counters converge on the alternative.
    const conflictId = openConflicts(a, 'field').find((x) => x.customerId === customerId)!.id;
    const otherPhone = winnerPhone === '9000000002' ? '9000000003' : '9000000002';
    must(a.cmd.resolveConflict({ conflictId, action: 'apply_alternative' }), 'resolve field conflict with other value');
    await h.syncAll(devices);
    await h.assertConverged(devices);

    for (const d of devices) {
      h.expectEqual(d.q.customer(customerId)?.phone, otherPhone, `${d.name}: phone updated to other value`);
    }
    h.expectEqual(b.q.conflict(conflictId)?.status, 'resolved', 'Counter 2 sees conflict resolved');
    h.expectEqual((await h.serverSummary()).counts.openConflicts, 0, 'open conflicts on server after resolve');
  },
};
