import { describe, expect, it } from 'vitest';
import { OpSchema, OP_TYPES } from './ops';

const env = {
  opId: '019b1000-1700-7000-8000-000000000001',
  deviceId: 'd000000001',
  hlc: '1765500000000-0000-d000000001',
  wallTime: 1_765_500_000_000,
  knownSeq: 0,
  v: 1 as const,
};
const P = '019b1000-1700-7000-8000-0000000000aa';
const C = '019b1000-1700-7000-8000-0000000000bb';
const E = '019b1000-1700-7000-8000-0000000000cc';

function sale(lineTotalPaise: number, totalPaise: number) {
  return {
    ...env,
    type: 'sale.create',
    payload: {
      entryId: E,
      customerId: C,
      balanceBeforePaise: 0,
      note: null,
      totalPaise,
      lines: [{ productId: P, name: 'Rice 1kg', unit: 'pcs', qtyMilli: 2000, unitPricePaise: 6000, lineTotalPaise }],
    },
  };
}

describe('OpSchema', () => {
  it('accepts a correct sale', () => {
    expect(OpSchema.safeParse(sale(12000, 12000)).success).toBe(true);
  });

  it('rejects a sale whose totals do not match its lines', () => {
    expect(OpSchema.safeParse(sale(12000, 11000)).success).toBe(false);
    expect(OpSchema.safeParse(sale(11000, 11000)).success).toBe(false);
  });

  it('rejects a balance adjustment where target is not expected + delta', () => {
    const op = { ...env, type: 'balance.adjust', payload: { entryId: E, customerId: C, deltaPaise: 100, expectedBalancePaise: 500, targetBalancePaise: 700, reason: 'Fix' } };
    expect(OpSchema.safeParse(op).success).toBe(false);
  });

  it('lists all 13 op types', () => {
    expect(OP_TYPES).toHaveLength(13);
  });
});
