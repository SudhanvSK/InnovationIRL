import { describe, expect, it } from 'vitest';
import { scenarios } from '../src/scenarios';

describe('scenario registry', () => {
  it('has unique ids sorted ascending', () => {
    const ids = scenarios.map((s) => s.id);
    expect(ids).toEqual([...new Set(ids)].sort());
  });

  // A6 replaces this with: run every registered scenario in-process and expect PASS.
});
