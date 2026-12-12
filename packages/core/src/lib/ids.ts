// IDs: UUIDv7 for entities and ops, short device ids. Randomness comes from a pluggable source:
// the app calls setRandomSource(n => Crypto.getRandomBytes(n)); tests use seededRandomBytes for determinism.

export type RandomSource = (n: number) => Uint8Array;

function defaultSource(n: number): Uint8Array {
  const bytes = new Uint8Array(n);
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (c?.getRandomValues) {
    c.getRandomValues(bytes);
    return bytes;
  }
  throw new Error('No random source: call setRandomSource() first');
}

let source: RandomSource = defaultSource;

export function setRandomSource(fn: RandomSource): void {
  source = fn;
}

export function randomBytes(n: number): Uint8Array {
  const b = source(n);
  if (b.length < n) throw new Error('random source returned too few bytes');
  return b;
}

const HEX = '0123456789abcdef';
function toHex(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += HEX[b >> 4]! + HEX[b & 15]!;
  return s;
}

/** n random bytes as 2n hex characters. */
export function randomHex(n: number): string {
  return toHex(randomBytes(n));
}

/** RFC 9562 UUIDv7: 48-bit ms timestamp, version 7, variant 10, random rest. */
export function uuidv7(nowMs: number): string {
  const b = randomBytes(16).slice(0, 16);
  let ts = Math.max(0, Math.floor(nowMs));
  for (let i = 5; i >= 0; i--) {
    b[i] = ts % 256;
    ts = Math.floor(ts / 256);
  }
  b[6] = (b[6]! & 0x0f) | 0x70;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = toHex(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

/** "d" + 9 characters of 0-9a-z, for example "d7k2m9x0qa". */
export function newDeviceId(): string {
  let out = 'd';
  while (out.length < 10) {
    for (const byte of randomBytes(16)) {
      if (byte < 252 && out.length < 10) out += ALPHABET[byte % 36];
    }
  }
  return out;
}
