import { describe, expect, it } from 'vitest';
import { dayKeyIST } from '../lib/time';
import { WALKIN_CUSTOMER_ID } from '../model/primitives';
import { foldCustomerLedger } from './ledger';
import { shuffle, prng, SimWorld } from './testkit';

function setup() {
  const w = new SimWorld();
  const A = w.device('dcounter01');
  const B = w.device('dcounter02');
  const C = w.device('dcounter03');
  const c = A.customer('Lakshmi');
  const p = A.product('Rice', 5000, 100_000);
  A.sync();
  B.sync();
  C.sync();
  return { w, A, B, C, c, p };
}
const statusOf = (r: ReturnType<typeof foldCustomerLedger>) => Object.fromEntries(r.entries.map((e) => [e.id, e.status]));
const ids = (r: ReturnType<typeof foldCustomerLedger>) => r.conflicts.map((k) => k.id);

describe('foldCustomerLedger', () => {
  it('sale +, payment -, adjustment +/-: balance is the sum of active entries', () => {
    const { A, c, p } = setup();
    A.sale(c, [{ productId: p, qtyMilli: 2000 }]);
    A.payment(c, 3000, 'upi');
    A.adjust(c, 7000, 6500);
    const r = foldCustomerLedger(A.ops());
    expect(r.balancePaise).toBe(10_000 - 3000 - 500);
    expect(r.entries.map((e) => e.kind).sort()).toEqual(['adjustment', 'payment', 'sale']);
    expect(r.entries.find((e) => e.kind === 'payment')).toMatchObject({ amountPaise: -3000, method: 'upi', rootId: r.entries.find((e) => e.kind === 'payment')!.id });
    expect(r.conflicts).toEqual([]);
  });

  it('same result for any order and duplicates of the ops', () => {
    const { A, c, p } = setup();
    const s = A.sale(c, [{ productId: p, qtyMilli: 1000 }]);
    A.correctSale(s, [{ productId: p, qtyMilli: 3000 }]);
    A.payment(c, 1000);
    const ops = A.ops();
    expect(foldCustomerLedger(shuffle([...ops, ...ops], prng(7)))).toEqual(foldCustomerLedger(ops));
  });

  it('void: active -> voided; a second void is a no-op, not a conflict', () => {
    const { A, B, c, p } = setup();
    const s = A.sale(c, [{ productId: p, qtyMilli: 1000 }]);
    A.sync();
    B.sync();
    A.void(s);
    B.void(s);
    A.sync();
    B.sync();
    A.sync();
    const r = foldCustomerLedger(A.ops());
    expect(statusOf(r)[s]).toBe('voided');
    expect(r.balancePaise).toBe(0);
    expect(r.conflicts).toEqual([]);
  });

  it('correct: target superseded, replacement active with the root id and the root day', () => {
    const { w, A, c, p } = setup();
    const s = A.sale(c, [{ productId: p, qtyMilli: 1000 }]);
    w.advance(2 * 86_400_000);
    const r1 = A.correctSale(s, [{ productId: p, qtyMilli: 2000 }]);
    const r2 = A.correctSale(r1, [{ productId: p, qtyMilli: 3000 }]);
    const r = foldCustomerLedger(A.ops());
    expect(statusOf(r)).toMatchObject({ [s]: 'superseded', [r1]: 'superseded', [r2]: 'active' });
    const e2 = r.entries.find((e) => e.id === r2)!;
    const e0 = r.entries.find((e) => e.id === s)!;
    expect(e2).toMatchObject({ replacesId: r1, rootId: s, dayKey: e0.dayKey, reason: 'Wrong qty' });
    expect(dayKeyIST(e2.wallTime)).not.toBe(e0.dayKey);
    expect(r.balancePaise).toBe(15_000);
  });

  it('competing corrections: the first in canonical order wins, the other is conflict_superseded', () => {
    const { A, B, c, p } = setup();
    const s = A.sale(c, [{ productId: p, qtyMilli: 1000 }]);
    A.sync();
    B.sync();
    const ra = A.correctSale(s, [{ productId: p, qtyMilli: 2000 }]);
    const rb = B.correctSale(s, [{ productId: p, qtyMilli: 4000 }]);
    A.sync();
    B.sync();
    const r = foldCustomerLedger(B.ops());
    expect(statusOf(r)).toMatchObject({ [s]: 'superseded', [ra]: 'active', [rb]: 'conflict_superseded' });
    expect(ids(r)).toEqual([`competing_correction:${s}:${rb}`]);
    expect(r.conflicts[0]?.detail).toMatchObject({ kept: { entryId: ra }, other: { entryId: rb }, entryKind: 'sale' });
    expect(r.balancePaise).toBe(10_000);
  });

  it('void of a superseded entry voids the whole chain below it (conflict_voided)', () => {
    const { A, B, c, p } = setup();
    const s = A.sale(c, [{ productId: p, qtyMilli: 1000 }]);
    A.sync();
    B.sync();
    const r1 = A.correctSale(s, [{ productId: p, qtyMilli: 2000 }]);
    const r2 = A.correctSale(r1, [{ productId: p, qtyMilli: 3000 }]);
    B.void(s);
    A.sync();
    B.sync();
    A.sync();
    const r = foldCustomerLedger(A.ops());
    expect(statusOf(r)).toMatchObject({ [s]: 'voided', [r1]: 'conflict_voided', [r2]: 'conflict_voided' });
    expect(ids(r)).toEqual([`void_vs_correct:${s}`]);
    expect(r.conflicts[0]?.detail).toMatchObject({ corrected: { entryId: r2 }, voided: { entryId: s } });
    expect(r.balancePaise).toBe(0);
  });

  it('a correction of a voided entry becomes conflict_voided', () => {
    const { A, B, c } = setup();
    const pay = A.payment(c, 5000);
    A.sync();
    B.sync();
    B.void(pay);
    B.sync();
    const fix = A.correctPayment(pay, 6000);
    A.sync();
    const r = foldCustomerLedger(A.ops());
    expect(statusOf(r)).toMatchObject({ [pay]: 'voided', [fix]: 'conflict_voided' });
    expect(ids(r)).toEqual([`void_vs_correct:${pay}`]);
    expect(r.balancePaise).toBe(0);
  });

  it('ignores a reused entry id and references to unknown entries', () => {
    const { w, A, c } = setup();
    const pay = A.payment(c, 5000);
    A.make('payment.create', { entryId: pay, customerId: c, amountPaise: 9999, method: 'cash', note: null, balanceBeforePaise: 0 });
    w.entryCustomer.set('ghost', c);
    A.make('entry.void', { targetEntryId: w.id(), customerId: c, reason: 'x' });
    const r = foldCustomerLedger(A.ops());
    expect(r.entries).toHaveLength(1);
    expect(r.balancePaise).toBe(-5000);
  });

  it('stale_adjustment: acknowledged adjustment and a concurrent ledger op of the same customer', () => {
    const { A, B, c, p } = setup();
    const adj = A.adjust(c, 0, 10_000);
    B.sale(c, [{ productId: p, qtyMilli: 1000 }]);
    A.sync();
    B.sync();
    A.sync();
    const r = foldCustomerLedger(A.ops());
    expect(ids(r)).toEqual([`stale_adjustment:${adj}`]);
    expect(r.conflicts[0]?.detail).toMatchObject({ unseenCount: 1, balanceNowPaise: 15_000, adjustment: { expectedBalancePaise: 0, targetBalancePaise: 10_000 } });
  });

  it('no stale_adjustment when the adjustment saw everything, or after it is voided', () => {
    const { A, B, c, p } = setup();
    B.sale(c, [{ productId: p, qtyMilli: 1000 }]);
    B.sync();
    A.sync();
    A.adjust(c, 5000, 4000);
    A.sync();
    B.sync();
    expect(foldCustomerLedger(B.ops()).conflicts).toEqual([]);
    const adj = A.adjust(c, 4000, 0);
    B.payment(c, 100);
    A.sync();
    B.sync();
    expect(ids(foldCustomerLedger(B.ops()))).toEqual([`stale_adjustment:${adj}`]);
    B.void(adj);
    B.sync();
    expect(foldCustomerLedger(B.ops()).conflicts).toEqual([]);
  });

  it('duplicate_payment: same customer, same amount, concurrent; not causal, not different amounts', () => {
    const { A, B, C, c } = setup();
    const p1 = A.payment(c, 50_000);
    const p2 = B.payment(c, 50_000);
    C.payment(c, 40_000);
    for (const d of [A, B, C, A, B]) d.sync();
    const p4 = B.payment(c, 50_000); // B has seen p1 and p2: not concurrent with them
    B.sync();
    const r = foldCustomerLedger(B.ops());
    const [lo, hi] = p1 < p2 ? [p1, p2] : [p2, p1];
    expect(ids(r)).toEqual([`duplicate_payment:${lo}:${hi}`]);
    expect(r.conflicts[0]?.detail).toMatchObject({ amountPaise: 50_000, first: { entryId: p1 }, second: { entryId: p2 } });
    expect(ids(r).some((id) => id.includes(p4))).toBe(false);
  });

  it('duplicate_payment skips walk-in (cash sales are sale + payment on every counter)', () => {
    const { A, B } = setup();
    A.payment(WALKIN_CUSTOMER_ID, 5000);
    B.payment(WALKIN_CUSTOMER_ID, 5000);
    A.sync();
    B.sync();
    A.sync();
    expect(foldCustomerLedger(A.ops()).conflicts).toEqual([]);
  });
});
