// GOLDEN TEST: copy this style for every test in the repo.
// One describe per function, short `it` names that read as sentences, plain literal inputs and outputs.
import { describe, expect, it } from 'vitest';
import { formatPaise, formatPaiseShort, lineTotalOf, parseRupeesInput, sumPaise } from './money';

describe('formatPaise', () => {
  it('formats with the rupee sign and two decimals', () => {
    expect(formatPaise(0)).toBe('₹0.00');
    expect(formatPaise(5)).toBe('₹0.05');
    expect(formatPaise(50_000)).toBe('₹500.00');
  });

  it('uses Indian digit grouping', () => {
    expect(formatPaise(123_456_00)).toBe('₹1,23,456.00');
    expect(formatPaise(1_234_567_89)).toBe('₹12,34,567.89');
    expect(formatPaise(1_000_00)).toBe('₹1,000.00');
  });

  it('puts the minus sign before the rupee sign', () => {
    expect(formatPaise(-50_000)).toBe('-₹500.00');
  });
});

describe('formatPaiseShort', () => {
  it('shortens thousands, lakhs and crores', () => {
    expect(formatPaiseShort(95_000)).toBe('₹950');
    expect(formatPaiseShort(12_300_00)).toBe('₹12.3K');
    expect(formatPaiseShort(1_20_000_00)).toBe('₹1.2L');
    expect(formatPaiseShort(3_40_00_000_00)).toBe('₹3.4Cr');
    expect(formatPaiseShort(-1_00_000_00)).toBe('-₹1L');
  });
});

describe('parseRupeesInput', () => {
  it('reads plain and formatted rupees as paise', () => {
    expect(parseRupeesInput('12')).toBe(1200);
    expect(parseRupeesInput('1,234.5')).toBe(123_450);
    expect(parseRupeesInput('₹ 12')).toBe(1200);
    expect(parseRupeesInput('Rs 40.25')).toBe(4025);
    expect(parseRupeesInput('.5')).toBe(50);
  });

  it('rejects junk, negatives and more than two decimals', () => {
    expect(parseRupeesInput('')).toBeNull();
    expect(parseRupeesInput('abc')).toBeNull();
    expect(parseRupeesInput('-5')).toBeNull();
    expect(parseRupeesInput('1.234')).toBeNull();
    expect(parseRupeesInput('NaN')).toBeNull();
  });
});

describe('lineTotalOf', () => {
  it('multiplies qty in thousandths by the unit price', () => {
    expect(lineTotalOf(3000, 1500)).toBe(4500); // 3 pcs x ₹15
    expect(lineTotalOf(1500, 6000)).toBe(9000); // 1.5 kg x ₹60
  });

  it('rounds to the nearest paisa', () => {
    expect(lineTotalOf(333, 100)).toBe(33);
    expect(lineTotalOf(250, 333)).toBe(83);
  });
});

describe('sumPaise', () => {
  it('adds amounts', () => {
    expect(sumPaise([100, 250, -50])).toBe(300);
    expect(sumPaise([])).toBe(0);
  });
});
