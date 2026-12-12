// buildConflictView: plain-English title, description, versions and actions per kind (track-A brief, A1).
import { describe, expect, it } from 'vitest';
import { WALKIN_CUSTOMER_ID } from '../model/primitives';
import type { ConflictKind } from '../model/views';
import { buildConflictView, type ConflictNames } from './conflicts';
import { foldShop } from './foldShop';
import { SimWorld } from './testkit';
import type { ShopState } from './types';

/** One shop that ends with at least one conflict of every kind. */
function everyKind(): { s: ShopState; names: ConflictNames } {
  const w = new SimWorld();
  const A = w.device('dcounter01');
  const B = w.device('dcounter02');
  const sync = () => {
    A.sync();
    B.sync();
    A.sync();
  };
  const c = A.customer('Lakshmi', '9000000001');
  const p = A.product('Sunflower Oil 1L', 18_000, 1000);
  const s1 = A.sale(c, [{ productId: p, qtyMilli: 1000 }]);
  const s2 = A.sale(c, [{ productId: p, qtyMilli: 1000 }]);
  const s3 = A.sale(c, [{ productId: p, qtyMilli: 1000 }]);
  sync();
  A.updateCustomer(c, { phone: '9000000002' }); // field
  B.updateCustomer(c, { phone: '9000000003' });
  A.adjust(c, 54_000, 100_000); // stale_adjustment (B's ops below are concurrent)
  A.payment(c, 50_000); // duplicate_payment
  B.payment(c, 50_000);
  A.correctSale(s1, [{ productId: p, qtyMilli: 2000 }]); // void_vs_correct
  B.void(s1);
  A.correctSale(s2, [{ productId: p, qtyMilli: 3000 }]); // competing_correction
  B.correctSale(s2, [{ productId: p, qtyMilli: 500 }]);
  void s3;
  A.customer('Ramesh K'); // duplicate_customer
  B.customer('ramesh k');
  const d = A.customer('Dinesh');
  A.sale(d, [{ productId: p, qtyMilli: 1000 }]); // oversell (stock already below zero after this)
  sync();
  A.updateCustomer(d, { archived: true }); // archived_with_balance
  sync();
  const s = foldShop(A.ops());
  const names: ConflictNames = {
    device: (id) => (id === 'dcounter01' ? 'Counter 1' : 'Counter 2'),
    customer: (id) => s.customers.get(id)?.name ?? 'Unknown',
    product: (id) => s.products.get(id)?.name ?? 'Unknown',
  };
  return { s, names };
}

describe('buildConflictView', () => {
  const { s, names } = everyKind();
  const view = (kind: ConflictKind) => {
    const rec = [...s.conflicts.values()].find((c) => c.kind === kind);
    if (!rec) throw new Error(`no ${kind} conflict`);
    return buildConflictView(rec, names, s.resolutions.get(rec.id) ?? null);
  };
  const labels = (kind: ConflictKind) => view(kind).actions.map((a) => `${a.action}:${a.label}`);

  it('field', () => {
    const v = view('field');
    expect(v.title).toBe('Phone changed on 2 counters');
    expect(v.description).toContain('Lakshmi');
    expect(v.versions.map((x) => x.fields[0]?.value)).toEqual(['9000000003', '9000000002']);
    expect(labels('field')).toEqual(['accept:Keep', 'apply_alternative:Use other value']);
  });
  it('stale_adjustment', () => {
    const v = view('stale_adjustment');
    expect(v.description).toContain('Counter 1 set Lakshmi');
    expect(v.description).toContain('without seeing Counter 2');
    expect(labels('stale_adjustment')[0]).toMatch(/^accept:Keep ₹/);
    expect(labels('stale_adjustment')[1]).toBe('apply_alternative:Make it ₹1,000.00');
  });
  it('void_vs_correct', () => {
    expect(view('void_vs_correct').description).toBe('Corrected on Counter 1, voided on Counter 2. The void wins: the balance excludes both versions.');
    expect(labels('void_vs_correct')).toEqual(['accept:Keep void', 'apply_alternative:Restore corrected sale']);
  });
  it('competing_correction', () => {
    expect(view('competing_correction').title).toBe('Sale corrected on 2 counters');
    expect(labels('competing_correction')).toEqual(['accept:Keep this correction', 'apply_alternative:Use other correction']);
  });
  it('duplicate_payment', () => {
    expect(view('duplicate_payment').description).toBe('Possible duplicate payment ₹500.00 from Lakshmi (Counter 1 and Counter 2).');
    expect(labels('duplicate_payment')).toEqual(['apply_alternative:Void the second one', 'accept:Both are real']);
    expect(view('duplicate_payment').actions[0]?.tone).toBe('danger');
  });
  it('duplicate_customer', () => {
    expect(view('duplicate_customer').description).toMatch(/^Possible duplicate: Ramesh K \(Counter \d\) and ramesh k \(Counter \d\)\.$/i);
    expect(labels('duplicate_customer')).toEqual(['apply_alternative:Merge', 'accept:Different people']);
  });
  it('oversell', () => {
    const v = view('oversell');
    expect(v.title).toBe('Oversold Sunflower Oil 1L');
    expect(v.description).toMatch(/^Oversold Sunflower Oil 1L by \d+ pcs\. Stock is now -\d+ pcs\.$/);
    expect(labels('oversell')).toEqual(['accept:Acknowledge']);
  });
  it('archived_with_balance', () => {
    expect(view('archived_with_balance').description).toBe('Dinesh was archived on Counter 1 but still has a balance of ₹180.00.');
    expect(labels('archived_with_balance')).toEqual(['apply_alternative:Unarchive', 'accept:Keep archived']);
  });
  it('status, detectedAt and resolution', () => {
    const rec = [...s.conflicts.values()][0]!;
    const open = buildConflictView(rec, names, null);
    expect(open.status).toBe('open');
    expect(open.resolution).toBeNull();
    expect(open.detectedAt).toBeGreaterThan(1_700_000_000_000);
    const resolved = buildConflictView(rec, names, { conflictId: rec.id, opId: 'x', action: 'dismiss', hlc: rec.detectedHlc, deviceId: 'dcounter02', wallTime: 5 });
    expect(resolved).toMatchObject({ status: 'resolved', resolution: { action: 'dismiss', at: 5, deviceName: 'Counter 2' } });
  });
  it('no em dashes in any text', () => {
    for (const rec of s.conflicts.values()) {
      const v = buildConflictView(rec, names, null);
      expect(JSON.stringify(v)).not.toContain('—');
    }
    expect(WALKIN_CUSTOMER_ID).toBeTruthy();
  });
});
