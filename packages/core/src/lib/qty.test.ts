import { describe, expect, it } from 'vitest';
import { formatQty, isDecimalUnit, parseQtyInput } from './qty';

describe('isDecimalUnit', () => {
  it('is true only for kg and l', () => {
    expect(isDecimalUnit('kg')).toBe(true);
    expect(isDecimalUnit('l')).toBe(true);
    expect(isDecimalUnit('pcs')).toBe(false);
    expect(isDecimalUnit('g')).toBe(false);
  });
});

describe('formatQty', () => {
  it('formats whole and decimal quantities', () => {
    expect(formatQty(1500, 'kg')).toBe('1.5 kg');
    expect(formatQty(3000, 'pcs')).toBe('3 pcs');
    expect(formatQty(500_000, 'g')).toBe('500 g');
    expect(formatQty(1250, 'l')).toBe('1.25 l');
    expect(formatQty(-2000, 'pcs')).toBe('-2 pcs');
  });
});

describe('parseQtyInput', () => {
  it('accepts whole numbers for count units', () => {
    expect(parseQtyInput('3', 'pcs')).toBe(3000);
    expect(parseQtyInput('500', 'g')).toBe(500_000);
  });

  it('rejects decimals for count units', () => {
    expect(parseQtyInput('1.5', 'pcs')).toBeNull();
  });

  it('accepts up to 3 decimals for kg and l', () => {
    expect(parseQtyInput('1.5', 'kg')).toBe(1500);
    expect(parseQtyInput('0.25', 'l')).toBe(250);
    expect(parseQtyInput('1.2345', 'kg')).toBeNull();
  });

  it('rejects junk and negatives', () => {
    expect(parseQtyInput('', 'pcs')).toBeNull();
    expect(parseQtyInput('-1', 'kg')).toBeNull();
    expect(parseQtyInput('x', 'kg')).toBeNull();
  });
});
