import { describe, expect, it } from 'vitest';
import { maskName, maskPhone, normalizeName, normalizePhone } from './text';

describe('normalizeName', () => {
  it('trims, collapses spaces and lowercases', () => {
    expect(normalizeName('  Ramesh   Kumar ')).toBe('ramesh kumar');
  });
});

describe('normalizePhone', () => {
  it('accepts common Indian formats', () => {
    expect(normalizePhone('9000000001')).toBe('9000000001');
    expect(normalizePhone('+91 90000 00001')).toBe('9000000001');
    expect(normalizePhone('09000000001')).toBe('9000000001');
  });

  it('rejects numbers that are not Indian mobiles', () => {
    expect(normalizePhone('12345')).toBeNull();
    expect(normalizePhone('5000000001')).toBeNull();
    expect(normalizePhone('')).toBeNull();
  });
});

describe('maskPhone and maskName', () => {
  it('hides most of the value', () => {
    expect(maskPhone('9876543210')).toBe('98xxxxx210');
    expect(maskName('Ramesh Kumar')).toBe('R*** K.');
    expect(maskName('Lakshmi')).toBe('L***');
  });
});
