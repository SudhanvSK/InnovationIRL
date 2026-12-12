import { describe, expect, it } from 'vitest';
import { HLC_MAX_COUNTER, formatHlc, parseHlc, receive, tick } from './hlc';

const DEV = 'd000000001';

describe('formatHlc and parseHlc', () => {
  it('round-trips and sorts as strings', () => {
    const a = formatHlc(1_765_500_000_000, 0, DEV);
    const b = formatHlc(1_765_500_000_000, 1, DEV);
    expect(a).toBe('1765500000000-0000-d000000001');
    expect(parseHlc(b)).toEqual({ pt: 1_765_500_000_000, c: 1, deviceId: DEV });
    expect(a < b).toBe(true);
  });

  it('throws on a malformed string', () => {
    expect(() => parseHlc('nope')).toThrow();
  });
});

describe('tick', () => {
  it('uses wall time when it moved forward', () => {
    expect(tick({ pt: 100, c: 5 }, 200)).toEqual({ pt: 200, c: 0 });
  });

  it('bumps the counter when wall time did not move', () => {
    expect(tick({ pt: 200, c: 5 }, 150)).toEqual({ pt: 200, c: 6 });
  });

  it('moves to the next ms when the counter overflows', () => {
    expect(tick({ pt: 200, c: HLC_MAX_COUNTER }, 150)).toEqual({ pt: 201, c: 0 });
  });
});

describe('receive', () => {
  it('jumps past a remote clock that is ahead', () => {
    expect(receive({ pt: 100, c: 0 }, formatHlc(500, 3, DEV), 200)).toEqual({ pt: 500, c: 4 });
  });

  it('keeps local time when it is ahead', () => {
    expect(receive({ pt: 900, c: 2 }, formatHlc(500, 3, DEV), 200)).toEqual({ pt: 900, c: 3 });
  });

  it('uses the larger counter when both are equal', () => {
    expect(receive({ pt: 500, c: 7 }, formatHlc(500, 3, DEV), 200)).toEqual({ pt: 500, c: 8 });
  });

  it('uses wall time when it is ahead of both', () => {
    expect(receive({ pt: 100, c: 7 }, formatHlc(150, 3, DEV), 300)).toEqual({ pt: 300, c: 0 });
  });
});
