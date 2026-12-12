// One pure-fold test per plan.md 7.3 scenario row: devices make ops offline, sync through the sequencing server,
// and every replica folds to the same state.
import { describe, expect, it } from 'vitest';
import { WALKIN_CUSTOMER_ID } from '../model/primitives';
import { stateChecksum } from './checksum';
import { foldShop } from './foldShop';
import { SimWorld, type SimDevice } from './testkit';
import type { ShopState } from './types';

function shop(skewB = 0) {
  const w = new SimWorld();
  return { w, A: w.device('dcounter01'), B: w.device('dcounter02', skewB) };
}
const ofKind = (s: ShopState, kind: string) => [...s.conflicts.values()].filter((c) => c.kind === kind);
function syncAll(...ds: SimDevice[]) {
  for (const d of ds) d.sync();
  for (const d of ds) d.sync();
}
function expectConverged(w: SimWorld): ShopState {
  const server = w.serverState();
  for (const d of w.devices) expect(stateChecksum(d.fold())).toBe(stateChecksum(server));
  return server;
}

describe('plan 7.3 scenarios', () => {
  it('1a: edits of different fields on two devices both apply, no conflict', () => {
    const { w, A, B } = shop();
    const c = A.customer('Ramesh', '9000000001');
    syncAll(A, B);
    A.updateCustomer(c, { phone: '9000000002' });
    B.updateCustomer(c, { name: 'Ramesh Kulkarni' });
    syncAll(A, B);
    const s = expectConverged(w);
    expect(s.customers.get(c)).toMatchObject({ name: 'Ramesh Kulkarni', phone: '9000000002' });
    expect(s.conflicts.size).toBe(0);
  });

  it('1b: same field edited concurrently: higher HLC wins, the loser is kept in a field conflict', () => {
    const { w, A, B } = shop();
    const c = A.customer('Ramesh', '9000000001');
    syncAll(A, B);
    const lost = A.updateCustomer(c, { phone: '9000000003' });
    const won = B.updateCustomer(c, { phone: '9000000004' });
    syncAll(A, B);
    const s = expectConverged(w);
    expect(s.customers.get(c)?.phone).toBe('9000000004');
    const id = `field:customer:${c}:phone:${lost.opId}`;
    expect([...s.conflicts.keys()]).toEqual([id]);
    expect(s.conflicts.get(id)?.detail).toMatchObject({ field: 'phone', winner: { opId: won.opId, value: '9000000004' }, loser: { opId: lost.opId, value: '9000000003' } });
    // A later edit made after seeing both is causal: no new conflict.
    A.updateCustomer(c, { phone: '9000000005' });
    syncAll(A, B);
    expect(expectConverged(w).conflicts.size).toBe(1);
  });

  for (const voidFirst of [false, true]) {
    it(`2: corrected on one device, voided on another (${voidFirst ? 'void' : 'correction'} first): void wins`, () => {
      const { w, A, B } = shop();
      const c = A.customer('Lakshmi');
      const p = A.product('Rice 1kg', 6000, 10_000);
      const s0 = A.sale(c, [{ productId: p, qtyMilli: 2000 }]);
      syncAll(A, B);
      let r: string;
      if (voidFirst) {
        B.void(s0);
        r = A.correctSale(s0, [{ productId: p, qtyMilli: 3000 }]);
      } else {
        r = A.correctSale(s0, [{ productId: p, qtyMilli: 3000 }]);
        B.void(s0);
      }
      syncAll(A, B);
      const s = expectConverged(w);
      expect(s.entries.get(s0)?.status).toBe('voided');
      expect(s.entries.get(r)?.status).toBe('conflict_voided');
      expect(s.balances.get(c)).toBe(0);
      expect(s.stock.get(p)).toBe(10_000);
      expect([...s.conflicts.keys()]).toEqual([`void_vs_correct:${s0}`]);
      expect(s.conflicts.get(`void_vs_correct:${s0}`)?.detail).toMatchObject({ corrected: { entryId: r } });
    });
  }

  it('3: last unit sold on two devices: stock -1 and an oversell at the sale that crossed zero', () => {
    const { w, A, B } = shop();
    const p = A.product('Sunflower Oil 1L', 18_000, 1000);
    syncAll(A, B);
    A.sale(WALKIN_CUSTOMER_ID, [{ productId: p, qtyMilli: 1000 }]);
    const second = B.sale(WALKIN_CUSTOMER_ID, [{ productId: p, qtyMilli: 1000 }]);
    syncAll(A, B);
    const s = expectConverged(w);
    expect(s.stock.get(p)).toBe(-1000);
    expect([...s.conflicts.keys()]).toEqual([`oversell:${p}:${second}`]);
    expect(s.conflicts.get(`oversell:${p}:${second}`)?.detail).toMatchObject({ stockBeforeMilli: 0, stockAfterMilli: -1000, stockNowMilli: -1000 });
    // Voiding the crossing sale removes the oversell.
    A.void(second);
    syncAll(A, B);
    const s2 = expectConverged(w);
    expect(s2.stock.get(p)).toBe(0);
    expect(ofKind(s2, 'oversell')).toEqual([]);
  });

  it('4: same payment entered on two counters is kept twice and flagged', () => {
    const { w, A, B } = shop();
    const c = A.customer('Lakshmi');
    syncAll(A, B);
    const p1 = A.payment(c, 50_000);
    const p2 = B.payment(c, 50_000);
    syncAll(A, B);
    const s = expectConverged(w);
    expect(s.balances.get(c)).toBe(-100_000);
    const id = `duplicate_payment:${p1 < p2 ? p1 : p2}:${p1 < p2 ? p2 : p1}`;
    expect([...s.conflicts.keys()]).toEqual([id]);
    expect(s.conflicts.get(id)?.detail).toMatchObject({ amountPaise: 50_000, first: { entryId: p1 }, second: { entryId: p2 } });
    // "Void the second one" removes the flag.
    A.void(p2);
    syncAll(A, B);
    expect(ofKind(expectConverged(w), 'duplicate_payment')).toEqual([]);
  });

  it('5: adjustment against a stale balance applies as a delta and raises stale_adjustment', () => {
    const { w, A, B } = shop();
    const c = A.customer('Suresh');
    const p = A.product('Dal', 80_000, 100_000);
    A.sale(c, [{ productId: p, qtyMilli: 1000 }]); // 800 rupees
    syncAll(A, B);
    const adj = A.adjust(c, 80_000, 100_000); // set to 1,000 having seen 800
    A.pull(); // nothing new yet
    B.sale(c, [{ productId: p, qtyMilli: 1000, unitPricePaise: 30_000 }]); // concurrent sale of 300
    // A's adjustment is not acknowledged yet: no stale_adjustment on A even after it sees B's sale.
    B.sync();
    A.pull();
    expect(ofKind(A.fold(), 'stale_adjustment')).toEqual([]);
    syncAll(A, B);
    const s = expectConverged(w);
    expect(s.balances.get(c)).toBe(130_000);
    expect([...s.conflicts.keys()]).toEqual([`stale_adjustment:${adj}`]);
    expect(s.conflicts.get(`stale_adjustment:${adj}`)?.detail).toMatchObject({ balanceNowPaise: 130_000, unseenCount: 1, adjustment: { targetBalancePaise: 100_000 } });
    // A later sale made after seeing the adjustment is not concurrent: the conflict does not grow.
    B.sale(c, [{ productId: p, qtyMilli: 1000, unitPricePaise: 1000 }]);
    syncAll(A, B);
    expect(expectConverged(w).conflicts.get(`stale_adjustment:${adj}`)?.detail).toMatchObject({ unseenCount: 1 });
  });

  it('6: a device clock 3 hours behind still orders causally; concurrency ignores wall time', () => {
    const { w, A, B } = shop(-3 * 3_600_000);
    const c = A.customer('Meena', '9000000006');
    A.updateCustomer(c, { phone: '9000000007' });
    syncAll(A, B);
    const late = B.updateCustomer(c, { phone: '9000000008' }); // B's wall clock is hours earlier, but it saw A's edit
    expect(late.wallTime).toBeLessThan(w.server.log[1]!.wallTime);
    syncAll(A, B);
    const s = expectConverged(w);
    expect(s.customers.get(c)?.phone).toBe('9000000008');
    expect(s.conflicts.size).toBe(0);
    // A device a day ahead edits concurrently: detected by knownSeq, the higher HLC wins.
    const C = w.device('dcounter03', 86_400_000);
    C.pull();
    const ahead = C.updateCustomer(c, { phone: '9000000009' });
    const behind = A.updateCustomer(c, { phone: '9000000010' });
    syncAll(A, B, C);
    const s2 = expectConverged(w);
    expect(s2.customers.get(c)?.phone).toBe('9000000009');
    expect([...s2.conflicts.keys()]).toEqual([`field:customer:${c}:phone:${behind.opId}`]);
    expect(ahead.hlc > behind.hlc).toBe(true);
  });

  it('7: lost ack: the retry gets duplicates with the original seqs and the state does not change', () => {
    const { w, A, B } = shop();
    const c = A.customer('Anita');
    A.payment(c, 10_000);
    const first = A.push({ dropAck: true });
    expect(first.map((r) => r.status)).toEqual(['applied', 'applied']);
    expect(A.pending()).toHaveLength(2);
    const retry = A.push();
    expect(retry.map((r) => r.status)).toEqual(['duplicate', 'duplicate']);
    expect(retry.map((r) => r.serverSeq)).toEqual(first.map((r) => r.serverSeq));
    expect(w.server.log).toHaveLength(2);
    syncAll(A, B);
    const s = expectConverged(w);
    const replayed = foldShop([...A.ops(), ...w.serverOps(), ...B.ops(), ...A.ops()]);
    expect(stateChecksum(replayed)).toBe(stateChecksum(s));
  });

  it('8: partial batch failure: the bad op and its dependents are rejected, the rest apply, replicas agree', () => {
    const { w, A, B } = shop();
    const c = A.customer('Ravi');
    const ghost = w.id(); // a product nobody created
    const bad = A.sale(c, [{ productId: ghost, qtyMilli: 1000, unitPricePaise: 500 }]);
    A.payment(c, 2000);
    A.void(bad);
    const before = A.fold();
    expect(before.balances.get(c)).toBe(-2000); // locally the bad sale counted (then its void removed it)
    const res = A.push();
    expect(res.map((r) => r.status)).toEqual(['applied', 'rejected', 'applied', 'rejected']);
    expect(res.map((r) => r.error?.code ?? null)).toEqual([null, 'UNKNOWN_REFERENCE', null, 'UNKNOWN_REFERENCE']);
    syncAll(A, B);
    const s = expectConverged(w);
    expect(s.entries.has(bad)).toBe(false);
    expect(s.balances.get(c)).toBe(-2000);
    expect(A.rejected()).toHaveLength(2);
  });

  it('9: same customer created on two devices: flagged, then merged into the earliest created', () => {
    const { w, A, B } = shop();
    const p = A.product('Sugar', 4500, 100_000);
    syncAll(A, B);
    const c1 = A.customer('Ramesh K', '9000000011');
    const c2 = B.customer('RAMESH K', '9000000012');
    A.sale(c1, [{ productId: p, qtyMilli: 1000 }]);
    B.sale(c2, [{ productId: p, qtyMilli: 2000 }]);
    syncAll(A, B);
    const s = expectConverged(w);
    const id = `duplicate_customer:${c1 < c2 ? c1 : c2}:${c1 < c2 ? c2 : c1}`;
    expect([...s.conflicts.keys()]).toEqual([id]);
    expect(s.conflicts.get(id)?.detail).toMatchObject({ matchedOn: 'name' });
    B.merge(c2, c1);
    B.resolve(id, 'apply_alternative');
    syncAll(A, B);
    const s2 = expectConverged(w);
    expect(s2.customers.get(c1)?.mergedIntoId).toBeNull();
    expect(s2.customers.get(c2)?.mergedIntoId).toBe(c1);
    expect(s2.balances.get(c1)).toBe(13_500);
    expect(s2.balances.get(c2)).toBe(9000);
    expect(s2.conflicts.has(id)).toBe(false); // same group now
    expect(s2.resolutions.get(id)?.action).toBe('apply_alternative');
  });

  it('10: flapping network: repeated pushes, lost acks and pulls never duplicate an op', () => {
    const { w, A, B } = shop();
    const c = A.customer('Kiran');
    const p = A.product('Tea', 2000, 50_000);
    A.push({ dropAck: true });
    B.customer('Farah');
    A.sale(c, [{ productId: p, qtyMilli: 1000 }]);
    A.push({ dropAck: true });
    B.push({ dropAck: true });
    A.pull();
    B.push();
    A.push({ dropAck: true });
    B.pull();
    A.payment(c, 1000);
    syncAll(B, A);
    const ids = w.server.log.map((o) => o.opId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(5);
    const s = expectConverged(w);
    expect(s.balances.get(c)).toBe(1000);
  });
});
