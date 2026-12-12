import { describe, expect, it } from 'vitest';
import { generateSeed } from '../src/generate';

describe('seed generator', () => {
  it('produces identical checksum and ops across two runs (days: 5)', () => {
    const a = generateSeed({ days: 5 });
    const b = generateSeed({ days: 5 });

    expect(a.checksum).toBe(b.checksum);
    expect(JSON.stringify(a.ops)).toBe(JSON.stringify(b.ops));
    expect(a.stats.negativeStock).toEqual([]);
    expect(a.stats.openConflicts).toBe(0);
    expect(a.ops.every((o) => o.deviceId === 'dseed00001')).toBe(true);
  });

  it('hits exact expected lowStock products and op volume range over 60 days', () => {
    const res = generateSeed();
    expect(res.stats.opCount).toBeGreaterThanOrEqual(1500);
    expect(res.stats.opCount).toBeLessThanOrEqual(3000);
    expect(res.stats.customers).toBe(25);
    expect(res.stats.products).toBe(40);
    expect(res.stats.negativeStock).toEqual([]);
    expect(res.stats.openConflicts).toBe(0);
    expect(res.stats.lowStock).toEqual([
      'Instant Noodles',
      'Sunflower Oil 1L',
      'Tea Powder 250g',
      'Toor Dal',
    ]);
  });
});
