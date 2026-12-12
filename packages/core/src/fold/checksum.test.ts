import { describe, expect, it } from 'vitest';
import { WALKIN_CUSTOMER_ID } from '../model/primitives';
import { stateCanonicalText, stateChecksum } from './checksum';
import { foldShop } from './foldShop';
import { prng, shuffle, SimWorld } from './testkit';

describe('stateChecksum', () => {
  it('empty shop: only the walk-in customer, stable text and a 64-char hex hash', () => {
    const s = foldShop([]);
    expect(stateCanonicalText(s)).toBe(
      ['khata-state-v1', 'customers', JSON.stringify([WALKIN_CUSTOMER_ID, 0, 0, null, 'Walk-in / cash', null]), 'products', 'entries', 'conflicts'].join('\n'),
    );
    expect(stateChecksum(s)).toMatch(/^[0-9a-f]{64}$/);
    expect(stateChecksum(foldShop([]))).toBe(stateChecksum(s));
  });

  it('is the same for any order of the same ops and changes with balances, statuses and resolutions', () => {
    const w = new SimWorld();
    const A = w.device('dcounter01');
    const c = A.customer('Lakshmi', '9000000001');
    const p = A.product('Rice', 5000, 10_000);
    const sale = A.sale(c, [{ productId: p, qtyMilli: 1000 }]);
    A.sale(WALKIN_CUSTOMER_ID, [{ productId: p, qtyMilli: 20_000 }]); // oversell conflict
    const base = A.ops();
    const sum = stateChecksum(foldShop(base));
    expect(stateChecksum(foldShop(shuffle(base, prng(1))))).toBe(sum);

    A.payment(c, 100);
    const afterPay = stateChecksum(foldShop(A.ops()));
    expect(afterPay).not.toBe(sum);
    A.void(sale);
    const afterVoid = stateChecksum(foldShop(A.ops()));
    expect(afterVoid).not.toBe(afterPay);
    const s = foldShop(A.ops());
    const [conflictId] = [...s.conflicts.keys()];
    A.resolve(conflictId!, 'accept');
    expect(stateChecksum(foldShop(A.ops()))).not.toBe(afterVoid);
  });

  it('lines are sorted by id with plain code-unit order', () => {
    const w = new SimWorld();
    const A = w.device('dcounter01');
    A.customer('B');
    A.customer('A');
    const text = stateCanonicalText(foldShop(A.ops()));
    const ids = text
      .split('\n')
      .filter((l) => l.startsWith('['))
      .map((l) => (JSON.parse(l) as string[])[0]!);
    expect(ids).toEqual([...ids].sort());
  });
});
