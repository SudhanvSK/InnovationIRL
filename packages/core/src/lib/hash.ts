// Pure-JS hashing (@noble/hashes v1): identical results on phone, server and tests.
import { pbkdf2 } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils';

export function sha256Hex(text: string): string {
  return bytesToHex(sha256(utf8ToBytes(text)));
}

/** PBKDF2-HMAC-SHA256, 32-byte key, as hex. */
export function pbkdf2Hex(pin: string, saltHex: string, iterations: number): string {
  return bytesToHex(pbkdf2(sha256, utf8ToBytes(pin), hexToBytes(saltHex), { c: iterations, dkLen: 32 }));
}
