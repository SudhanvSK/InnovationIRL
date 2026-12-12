import { describe, expect, it } from 'vitest';
import { dayLabel, daysOfMonth, shiftDay, shiftMonth } from './dates';

describe('dates', () => {
  it('shifts days across month and year boundaries in both directions', () => {
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDay('2027-01-01', -1)).toBe('2026-12-31');
    expect(shiftDay('2028-02-28', 1)).toBe('2028-02-29');
    expect(shiftDay('2028-03-01', -1)).toBe('2028-02-29');
  });

  it('shifts months across year boundaries in both directions', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(shiftMonth('2026-06', -6)).toBe('2025-12');
  });

  it('returns exact days of month including leap February 2028', () => {
    const feb2026 = daysOfMonth('2026-02');
    expect(feb2026).toHaveLength(28);
    expect(feb2026[0]).toBe('2026-02-01');
    expect(feb2026[27]).toBe('2026-02-28');

    const feb2028 = daysOfMonth('2028-02');
    expect(feb2028).toHaveLength(29);
    expect(feb2028[28]).toBe('2028-02-29');

    expect(daysOfMonth('2026-12')).toHaveLength(31);
  });

  it('formats day labels in English, Kannada, and Hindi', () => {
    expect(dayLabel('2026-12-12', 'en')).toBe('12 Dec');
    expect(dayLabel('2026-12-12', 'kn')).toBe('12 ಡಿಸೆಂಬರ್');
    expect(dayLabel('2026-12-12', 'hi')).toBe('12 दिसंबर');
    expect(dayLabel('2026-01-05', 'en')).toBe('5 Jan');
    expect(dayLabel('2026-01-05', 'kn')).toBe('5 ಜನವರಿ');
    expect(dayLabel('2026-01-05', 'hi')).toBe('5 जनवरी');
  });
});
