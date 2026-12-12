import { describe, expect, it } from 'vitest';
import { dayKeyIST, dayStartIST, formatDateTime, formatDay, monthKeyIST } from './time';

// 2026-12-12 09:35 UTC = 2026-12-12 15:05 IST
const T = Date.UTC(2026, 11, 12, 9, 35);

describe('dayKeyIST and monthKeyIST', () => {
  it('uses the IST calendar day', () => {
    expect(dayKeyIST(T)).toBe('2026-12-12');
    expect(monthKeyIST(T)).toBe('2026-12');
  });

  it('rolls over at IST midnight, not UTC midnight', () => {
    expect(dayKeyIST(Date.UTC(2026, 11, 12, 18, 29))).toBe('2026-12-12');
    expect(dayKeyIST(Date.UTC(2026, 11, 12, 18, 30))).toBe('2026-12-13');
  });
});

describe('formatDateTime', () => {
  it('shows day, month and 12-hour IST time', () => {
    expect(formatDateTime(T)).toBe('12 Dec, 3:05 PM');
    expect(formatDateTime(Date.UTC(2026, 11, 12, 18, 30))).toBe('13 Dec, 12:00 AM');
  });
});

describe('formatDay', () => {
  it('formats a day key', () => {
    expect(formatDay('2026-12-12')).toBe('12 Dec 2026');
    expect(formatDay('bad')).toBe('bad');
  });
});

describe('dayStartIST', () => {
  it('is IST midnight', () => {
    expect(dayKeyIST(dayStartIST('2026-12-12'))).toBe('2026-12-12');
    expect(dayKeyIST(dayStartIST('2026-12-12') - 1)).toBe('2026-12-11');
  });
});
