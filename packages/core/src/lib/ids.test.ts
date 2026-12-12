import { afterEach, describe, expect, it } from 'vitest';
import { Id, DeviceId } from '../model/primitives';
import { newDeviceId, randomHex, setRandomSource, uuidv7 } from './ids';

function counterSource(): (n: number) => Uint8Array {
  let k = 0;
  return (n) => Uint8Array.from({ length: n }, () => k++ % 256);
}

afterEach(() => {
  setRandomSource((n) => {
    const b = new Uint8Array(n);
    globalThis.crypto.getRandomValues(b);
    return b;
  });
});

describe('uuidv7', () => {
  it('matches the Id schema', () => {
    expect(Id.safeParse(uuidv7(1_765_500_000_000)).success).toBe(true);
  });

  it('starts with the timestamp so ids sort by time', () => {
    const a = uuidv7(1_765_500_000_000);
    const b = uuidv7(1_765_500_000_001);
    expect(a.slice(0, 13) < b.slice(0, 13)).toBe(true);
    const hex = (1_765_500_000_000).toString(16).padStart(12, '0');
    expect(a.replace('-', '').slice(0, 12)).toBe(hex);
  });

  it('is deterministic with a fixed random source', () => {
    setRandomSource(counterSource());
    const a = uuidv7(0);
    setRandomSource(counterSource());
    expect(uuidv7(0)).toBe(a);
  });
});

describe('newDeviceId', () => {
  it('matches the DeviceId schema', () => {
    for (let i = 0; i < 20; i++) expect(DeviceId.safeParse(newDeviceId()).success).toBe(true);
  });
});

describe('randomHex', () => {
  it('returns 2 hex characters per byte', () => {
    expect(randomHex(16)).toMatch(/^[0-9a-f]{32}$/);
  });
});
