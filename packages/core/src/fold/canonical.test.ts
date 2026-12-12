import { describe, expect, it } from 'vitest';
import type { SeqOp } from '../model/ops';
import { canonicalOps, compareCanonical, concurrent, sortCanonical, writeFields, type FieldRegisters, type FieldWriter } from './canonical';
import { SimWorld } from './testkit';

const info = (deviceId: string, knownSeq: number, serverSeq: number | null) => ({ deviceId, knownSeq, serverSeq });

describe('canonical order', () => {
  it('orders by hlc, then opId, with plain code-unit compare', () => {
    const a = { hlc: '1765500000000-0000-dcounter01', opId: 'b' };
    const b = { hlc: '1765500000000-0000-dcounter02', opId: 'a' };
    const c = { hlc: '1765500000000-0000-dcounter02', opId: 'c' };
    expect(sortCanonical([c, b, a])).toEqual([a, b, c]);
    expect(compareCanonical(a, a)).toBe(0);
  });
});

describe('concurrent (plan.md 6.1, knownSeq only)', () => {
  it('ops of the same device are never concurrent', () => {
    expect(concurrent(info('dcounter01', 0, 5), info('dcounter01', 0, 6))).toBe(false);
  });
  it('concurrent when neither had seen the other', () => {
    expect(concurrent(info('dcounter01', 3, 5), info('dcounter02', 4, 6))).toBe(true);
  });
  it('not concurrent when one author had pulled the other (seq <= knownSeq)', () => {
    expect(concurrent(info('dcounter01', 3, 5), info('dcounter02', 5, 6))).toBe(false);
    expect(concurrent(info('dcounter02', 5, 6), info('dcounter01', 3, 5))).toBe(false);
  });
  it('an unacknowledged op counts as seq +infinity', () => {
    expect(concurrent(info('dcounter01', 3, null), info('dcounter02', 0, 4))).toBe(true);
    expect(concurrent(info('dcounter01', 4, null), info('dcounter02', 0, 4))).toBe(false);
  });
});

describe('canonicalOps', () => {
  it('dedupes by opId keeping the acknowledged copy, drops rejected, sorts', () => {
    const w = new SimWorld();
    const A = w.device('dcounter01');
    const c = A.customer('Ramesh');
    A.payment(c, 100);
    A.push();
    const [create, pay] = A.ops() as [SeqOp, SeqOp];
    const pendingCopy = { ...create, serverSeq: null } as SeqOp;
    const rejected = { ...pay, rejected: true } as unknown as SeqOp;
    expect(canonicalOps([pay, pendingCopy, create])).toEqual([create, pay]);
    expect(canonicalOps([create, pendingCopy])[0]?.serverSeq).toBe(1);
    expect(canonicalOps([pay, rejected, create])).toEqual([create]);
  });
});

describe('writeFields (per-field LWW)', () => {
  const w = new SimWorld();
  const A = w.device('dcounter01');
  const B = w.device('dcounter02');
  const c = A.customer('X');
  const a1 = A.updateCustomer(c, { phone: '9000000001', note: 'a' });
  const b1 = B.updateCustomer(c, { phone: '9000000002' });
  const b2 = B.updateCustomer(c, { phone: '9000000002' });

  it('later op wins each field; a concurrent different value reports (winner, loser)', () => {
    const regs: FieldRegisters = new Map();
    const lost: [string, FieldWriter, FieldWriter][] = [];
    for (const op of [a1, b1]) writeFields(regs, op, op.type === 'customer.update' ? op.payload.set : {}, (f, win, lose) => lost.push([f, win, lose]));
    expect(regs.get('phone')?.value).toBe('9000000002');
    expect(regs.get('note')?.value).toBe('a');
    expect(lost.map(([f, win, lose]) => [f, win.opId, lose.opId])).toEqual([['phone', b1.opId, a1.opId]]);
  });
  it('no conflict for the same value or for ops of one device', () => {
    const regs: FieldRegisters = new Map();
    const lost: string[] = [];
    for (const op of [b1, b2]) writeFields(regs, op, op.type === 'customer.update' ? op.payload.set : {}, (f) => lost.push(f));
    expect(lost).toEqual([]);
  });
});
