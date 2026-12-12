// validateOpShape and validateOpForServer: one test per rule (track-A brief A1, plan.md 6.3).
import { describe, expect, it } from 'vitest';
import type { Op, SeqOp } from '../model/ops';
import { WALKIN_CUSTOMER_ID } from '../model/primitives';
import { SimWorld } from '../fold/testkit';
import { addToKnown, emptyKnownSets, validateOpForServer, validateOpShape, validateRawOpForServer, type KnownSets } from './validateOp';

const strip = (op: SeqOp): Op => {
  const { serverSeq, ...rest } = op;
  void serverSeq;
  return rest as Op;
};

function setup() {
  const w = new SimWorld();
  const A = w.device('dcounter01');
  const known: KnownSets = emptyKnownSets();
  const ctx = { authDeviceId: 'dcounter01', maxSeq: 10 };
  const accept = (op: SeqOp) => {
    const r = validateOpForServer(strip(op), known, ctx);
    expect(r).toEqual({ ok: true });
    addToKnown(known, strip(op));
  };
  const check = (op: SeqOp) => validateOpForServer(strip(op), known, ctx);
  /** Run a builder and return the op it made (builders return ids). */
  const made = (f: () => unknown): SeqOp => {
    f();
    return A.records[A.records.length - 1]!.op;
  };
  const c = A.customer('Lakshmi');
  const p = A.product('Rice', 5000, 1000);
  for (const op of A.ops()) accept(op);
  return { w, A, known, ctx, accept, check, made, c, p };
}
const code = (r: { ok: boolean; code?: string }) => (r.ok ? 'OK' : r.code);

describe('validateOpShape', () => {
  it('malformed is INVALID_SCHEMA; a value rule (refine) failure is INVALID_VALUE', () => {
    const { made, A, c } = setup();
    const op = strip(made(() => A.payment(c, 100)));
    expect(validateOpShape(op)).toMatchObject({ ok: true });
    expect(validateOpShape({ ...op, hlc: 'nope' })).toMatchObject({ ok: false, code: 'INVALID_SCHEMA' });
    const adj = strip(made(() => A.adjust(c, 0, 100)));
    const bad = { ...adj, payload: { ...(adj.payload as object), targetBalancePaise: 999 } };
    expect(validateOpShape(bad)).toMatchObject({ ok: false, code: 'INVALID_VALUE' });
  });
});

describe('validateOpForServer', () => {
  it('accepts a normal stream (walk-in is known without a create)', () => {
    const { made, A, accept, c, p } = setup();
    accept(made(() => A.sale(c, [{ productId: p, qtyMilli: 1000 }])));
    accept(made(() => A.sale(WALKIN_CUSTOMER_ID, [{ productId: p, qtyMilli: 1000 }])));
    accept(made(() => A.payment(WALKIN_CUSTOMER_ID, 5000)));
  });

  it('WRONG_DEVICE when the author is not the signed-in device', () => {
    const { made, A, known, c } = setup();
    expect(code(validateOpForServer(strip(made(() => A.payment(c, 100))), known, { authDeviceId: 'dcounter02', maxSeq: 10 }))).toBe('WRONG_DEVICE');
  });

  it('INVALID_VALUE when knownSeq is ahead of the server', () => {
    const { made, A, known, c } = setup();
    A.cursor = 11;
    expect(code(validateOpForServer(strip(made(() => A.payment(c, 100))), known, { authDeviceId: 'dcounter01', maxSeq: 10 }))).toBe('INVALID_VALUE');
  });

  it('UNKNOWN_REFERENCE for unknown customers, products and entries', () => {
    const { made, w, A, check, c } = setup();
    expect(code(check(made(() => A.payment(w.id(), 100))))).toBe('UNKNOWN_REFERENCE');
    expect(code(check(made(() => A.sale(c, [{ productId: w.id(), qtyMilli: 1000, unitPricePaise: 100 }]))))).toBe('UNKNOWN_REFERENCE');
    expect(code(check(A.updateCustomer(w.id(), { name: 'X' })))).toBe('UNKNOWN_REFERENCE');
    expect(code(check(A.updateProduct(w.id(), { pricePaise: 1 })))).toBe('UNKNOWN_REFERENCE');
    expect(code(check(made(() => A.stock(w.id(), 1000))))).toBe('UNKNOWN_REFERENCE');
    expect(code(check(A.merge(c, w.id())))).toBe('UNKNOWN_REFERENCE');
    w.entryCustomer.set('x', c);
    expect(code(check(A.make('entry.void', { targetEntryId: w.id(), customerId: c, reason: 'x' })))).toBe('UNKNOWN_REFERENCE');
  });

  it('UNKNOWN_REFERENCE when a void or correction names another customer, or a correction changes the kind', () => {
    const { made, A, accept, check, c, p } = setup();
    const other = A.customer('Other');
    accept(A.ops().at(-1)!);
    const pay = made(() => A.payment(c, 100));
    accept(pay);
    expect(code(check(A.make('entry.void', { targetEntryId: pay.type === 'payment.create' ? pay.payload.entryId : '', customerId: other, reason: 'x' })))).toBe('UNKNOWN_REFERENCE');
    const payId = pay.type === 'payment.create' ? pay.payload.entryId : '';
    expect(code(check(A.make('entry.correct', { targetEntryId: payId, customerId: c, reason: 'x', replacement: { kind: 'sale', entryId: A.world.id(), ...A.saleBody([{ productId: p, qtyMilli: 1000 }]) } })))).toBe(
      'UNKNOWN_REFERENCE',
    );
    expect(code(check(made(() => A.correctPayment(payId, 200))))).toBe('OK');
  });

  it('DUPLICATE_ENTITY_ID when a create reuses an id', () => {
    const { made, A, accept, check, c, p } = setup();
    expect(code(check(A.make('customer.create', { customerId: c, name: 'Again', phone: null, note: null, creditLimitPaise: null })))).toBe('DUPLICATE_ENTITY_ID');
    expect(code(check(A.make('customer.create', { customerId: WALKIN_CUSTOMER_ID, name: 'Walk', phone: null, note: null, creditLimitPaise: null })))).toBe('DUPLICATE_ENTITY_ID');
    expect(code(check(A.make('product.create', { productId: p, name: 'Again', unit: 'pcs', pricePaise: 1, lowStockMilli: 0, category: null, openingStockMilli: 0 })))).toBe(
      'DUPLICATE_ENTITY_ID',
    );
    const pay = made(() => A.payment(c, 100));
    accept(pay);
    const entryId = pay.type === 'payment.create' ? pay.payload.entryId : '';
    expect(code(check(A.make('payment.create', { entryId, customerId: c, amountPaise: 5, method: 'cash', note: null, balanceBeforePaise: 0 })))).toBe('DUPLICATE_ENTITY_ID');
    const mv = made(() => A.stock(p, 1000));
    accept(mv);
    const moveId = mv.type === 'stock.adjust' ? mv.payload.moveId : '';
    expect(code(check(A.make('stock.adjust', { moveId, productId: p, deltaMilli: 5, reason: 'restock', expectedStockMilli: null, note: null })))).toBe('DUPLICATE_ENTITY_ID');
  });

  it('NOT_ALLOWED: walk-in cannot be updated, merged or adjusted', () => {
    const { made, A, check, c } = setup();
    expect(code(check(A.updateCustomer(WALKIN_CUSTOMER_ID, { name: 'X' })))).toBe('NOT_ALLOWED');
    expect(code(check(made(() => A.adjust(WALKIN_CUSTOMER_ID, 0, 100))))).toBe('NOT_ALLOWED');
    expect(code(validateOpForServer({ ...strip(A.merge(c, c)), payload: { sourceId: WALKIN_CUSTOMER_ID, targetId: c } } as Op, emptyKnownSets(), { authDeviceId: 'dcounter01', maxSeq: 10 }))).toBe(
      'NOT_ALLOWED',
    );
  });

  it('INVALID_VALUE when sale totals do not add up', () => {
    const { made, A, known, ctx, c, p } = setup();
    const op = strip(made(() => A.sale(c, [{ productId: p, qtyMilli: 1000 }])));
    const bad = { ...op, payload: { ...(op.payload as object), totalPaise: 1 } } as Op;
    expect(code(validateOpForServer(bad, known, ctx))).toBe('INVALID_VALUE');
    expect(validateRawOpForServer(bad, known, ctx)).toMatchObject({ ok: false, code: 'INVALID_VALUE' });
  });

  it('conflict.resolve and settings.update reference nothing that must exist', () => {
    const { A, check } = setup();
    expect(code(check(A.resolve('oversell:a:b')))).toBe('OK');
    expect(code(check(A.settings({ shopName: 'Shop' })))).toBe('OK');
  });
});
