import { describe, expect, it } from 'vitest';
import { pbkdf2Hex, sha256Hex } from './hash';

describe('sha256Hex', () => {
  it('matches the standard test vector', () => {
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('pbkdf2Hex', () => {
  it('is deterministic and depends on the salt', () => {
    const a = pbkdf2Hex('1234', '00112233', 1000);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(pbkdf2Hex('1234', '00112233', 1000)).toBe(a);
    expect(pbkdf2Hex('1234', '00112234', 1000)).not.toBe(a);
  });
});
