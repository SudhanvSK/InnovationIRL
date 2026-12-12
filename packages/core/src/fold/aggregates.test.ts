// Unit tests per rule for customers, merges, products, settings and resolutions (plan.md 7.2).
import { describe, expect, it } from 'vitest';
import { WALKIN_CUSTOMER_ID } from '../model/primitives';
import { foldCustomerProfile } from './customers';
import { foldShop } from './foldShop';
import { detectArchivedWithBalance, detectDuplicateCustomers, foldMerges } from './merges';
import { activeSaleLines, foldProduct } from './products';
import { applyResolutions, foldResolutions } from './resolutions';
import { foldSettings } from './settings';
import { prng, shuffle, SimWorld } from './testkit';

function two() {
  const w = new SimWorld();
  return { w, A: w.device('dcounter01'), B: w.device('dcounter02') };
}

describe('customer profiles', () => {
  it('first create wins; updates before the create or of unknown ids are ignored', () => {
    const { w, A } = two();
    const id = w.id();
    A.make('customer.update', { customerId: id, set: { name: 'Early' }, prev: {} });
    A.make('customer.create', { customerId: id, name: 'First', phone: null, note: null, creditLimitPaise: null });
    A.make('customer.create', { customerId: id, name: 'Second', phone: '9000000001', note: null, creditLimitPaise: null });
    A.make('customer.update', { customerId: w.id(), set: { name: 'Ghost' }, prev: {} });
    const r = foldCustomerProfile(A.ops());
    expect([...r.customers.values()]).toMatchObject([{ id, name: 'First', phone: null, archived: false, mergedIntoId: null, createdByDevice: 'dcounter01' }]);
    expect(r.creates).toHaveLength(1);
  });

  it('concurrent edits with the same value are not a conflict', () => {
    const { A, B } = two();
    const c = A.customer('Ramesh');
    A.sync();
    B.sync();
    A.updateCustomer(c, { phone: '9000000001' });
    B.updateCustomer(c, { phone: '9000000001' });
    A.sync();
    B.sync();
    A.sync();
    expect(foldCustomerProfile(A.ops()).conflicts).toEqual([]);
  });

  it('archivedBy names the op that archived the customer', () => {
    const { A } = two();
    const c = A.customer('Ramesh');
    const arch = A.updateCustomer(c, { archived: true });
    const r = foldCustomerProfile(A.ops());
    expect(r.customers.get(c)?.archived).toBe(true);
    expect(r.archivedBy.get(c)?.opId).toBe(arch.opId);
  });
});

describe('merges (union-find)', () => {
  it('same partition for any merge order; representative = smallest (createdHlc, id)', () => {
    const { A } = two();
    const c1 = A.customer('One');
    const c2 = A.customer('Two');
    const c3 = A.customer('Three');
    const c4 = A.customer('Four');
    const m = [A.merge(c3, c2), A.merge(c2, c1), A.merge(c1, c3)];
    const customers = foldCustomerProfile(A.ops());
    const list = [...customers.customers.values()].map((c) => ({ id: c.id, createdHlc: c.createdHlc }));
    const r1 = foldMerges(list, m);
    const r2 = foldMerges(shuffle(list, prng(3)), shuffle(m, prng(4)).reverse());
    expect(r1).toEqual(r2);
    expect(r1.repOf.get(c3)).toBe(c1);
    expect(r1.repOf.get(c4)).toBe(c4);
    expect(r1.groups.get(c1)).toEqual([c1, c2, c3].sort());
  });

  it('group balance sits on the representative; members keep their own and point at it', () => {
    const { A } = two();
    const p = A.product('Rice', 1000, 10_000);
    const c1 = A.customer('One');
    const c2 = A.customer('Two');
    A.sale(c1, [{ productId: p, qtyMilli: 1000 }]);
    A.sale(c2, [{ productId: p, qtyMilli: 2000 }]);
    A.merge(c1, c2);
    const s = foldShop(A.ops());
    expect(s.balances.get(c1)).toBe(3000);
    expect(s.balances.get(c2)).toBe(2000);
    expect(s.customers.get(c2)?.mergedIntoId).toBe(c1);
  });

  it('duplicate customers: same phone or name, concurrent, not merged; never for one device', () => {
    const { A, B } = two();
    const a1 = A.customer('Ramesh', '9000000001');
    const b1 = B.customer('Ram', '9000000001');
    const a2 = A.customer('Anita');
    const b2 = B.customer('  anita ');
    const a3 = A.customer('Anita'); // same device as a2: never paired with a2, but concurrent with b2
    A.sync();
    B.sync();
    A.sync();
    const prof = foldCustomerProfile(A.ops());
    const repOf = new Map([...prof.customers.keys()].map((id) => [id, id]));
    const found = detectDuplicateCustomers(prof.creates, repOf);
    const key = (x: string, y: string) => `duplicate_customer:${x < y ? x : y}:${x < y ? y : x}`;
    expect(found.map((c) => c.id).sort()).toEqual([key(a1, b1), key(a2, b2), key(a3, b2)].sort());
    expect(found.find((c) => c.id === key(a1, b1))?.detail).toMatchObject({ matchedOn: 'phone' });
    repOf.set(b1, a1);
    expect(detectDuplicateCustomers(prof.creates, repOf).map((c) => c.id).sort()).toEqual([key(a2, b2), key(a3, b2)].sort());
  });

  it('archived_with_balance: archived customer whose group balance is not zero', () => {
    const { A, B } = two();
    const p = A.product('Rice', 1000, 10_000);
    const c = A.customer('One');
    A.sync();
    B.sync();
    const arch = A.updateCustomer(c, { archived: true });
    B.sale(c, [{ productId: p, qtyMilli: 1000 }]);
    A.sync();
    B.sync();
    A.sync();
    const s = foldShop(A.ops());
    expect([...s.conflicts.keys()]).toEqual([`archived_with_balance:${c}:${arch.opId}`]);
    const prof = foldCustomerProfile(A.ops());
    expect(detectArchivedWithBalance(prof.customers.values(), prof.archivedBy, () => 0)).toEqual([]);
  });
});

describe('products', () => {
  it('stock = opening + adjustments - active sale lines; a reused moveId counts once', () => {
    const { A } = two();
    const p = A.product('Oil', 18_000, 5000);
    const mv = A.stock(p, 2000);
    A.make('stock.adjust', { moveId: mv, productId: p, deltaMilli: 9000, reason: 'restock', expectedStockMilli: null, note: null });
    A.stock(p, -1000, 'damage');
    const s1 = A.sale(WALKIN_CUSTOMER_ID, [{ productId: p, qtyMilli: 1500 }]);
    A.sale(WALKIN_CUSTOMER_ID, [{ productId: p, qtyMilli: 500 }]);
    A.void(s1);
    const s = foldShop(A.ops());
    expect(s.stock.get(p)).toBe(5000 + 2000 - 1000 - 500);
    expect(s.products.get(p)).toMatchObject({ stockMilli: 5500, soldCount: 1 });
  });

  it('product fields: LWW with field:product conflicts', () => {
    const { A, B } = two();
    const p = A.product('Oil', 18_000);
    A.sync();
    B.sync();
    const lost = A.updateProduct(p, { pricePaise: 19_000 });
    B.updateProduct(p, { pricePaise: 20_000, category: 'oil' });
    A.sync();
    B.sync();
    A.sync();
    const r = foldProduct(A.ops(), []);
    expect(r.product).toMatchObject({ pricePaise: 20_000, category: 'oil' });
    expect(r.conflicts.map((c) => c.id)).toEqual([`field:product:${p}:pricePaise:${lost.opId}`]);
  });

  it('oversell at each sale line that takes stock from >= 0 to < 0, in canonical order', () => {
    const { A } = two();
    const p = A.product('Oil', 100, 1000);
    A.sale(WALKIN_CUSTOMER_ID, [{ productId: p, qtyMilli: 1000 }]);
    const x1 = A.sale(WALKIN_CUSTOMER_ID, [{ productId: p, qtyMilli: 1000 }]);
    A.sale(WALKIN_CUSTOMER_ID, [{ productId: p, qtyMilli: 1000 }]); // -1 to -2: no new crossing
    A.stock(p, 5000);
    const x2 = A.sale(WALKIN_CUSTOMER_ID, [{ productId: p, qtyMilli: 4000 }]);
    const s = foldShop(A.ops());
    expect([...s.conflicts.keys()].sort()).toEqual([`oversell:${p}:${x1}`, `oversell:${p}:${x2}`].sort());
    const lines = activeSaleLines(s.entries.values()).get(p) ?? [];
    expect(lines).toHaveLength(4);
  });
});

describe('settings', () => {
  it('per-field LWW; a lost concurrent value becomes field:settings:shop:<field>:<opId>', () => {
    const { A, B } = two();
    const lost = A.settings({ upiId: 'shop@upi', shopName: 'Shop A' });
    B.settings({ upiId: 'other@okaxis' });
    A.sync();
    B.sync();
    A.sync();
    const r = foldSettings(A.ops());
    expect(Object.fromEntries([...r.settings].map(([k, v]) => [k, v.value]))).toEqual({ shopName: 'Shop A', upiId: 'other@okaxis' });
    expect(r.conflicts.map((c) => c.id)).toEqual([`field:settings:shop:upiId:${lost.opId}`]);
  });
});

describe('resolutions', () => {
  it('the last conflict.resolve per conflict id wins and marks it resolved', () => {
    const { A, B } = two();
    A.resolve('oversell:x:y', 'accept');
    const last = B.resolve('oversell:x:y', 'dismiss');
    A.sync();
    B.sync();
    A.sync();
    const r = foldResolutions(A.ops());
    expect(r.get('oversell:x:y')).toMatchObject({ action: 'dismiss', opId: last.opId, deviceId: 'dcounter02' });
    const rec = { id: 'oversell:x:y', kind: 'oversell' as const, customerId: null, productId: 'x', detectedHlc: last.hlc, detail: {} };
    const open = { ...rec, id: 'oversell:x:z' };
    const out = applyResolutions([rec, open], A.ops());
    expect(out.conflicts.map((c) => c.status)).toEqual(['resolved', 'open']);
  });
});
