// Secrets in expo-secure-store (Android Keystore backed): the SQLCipher key and the device token.
// Keys match [A-Za-z0-9._-] (LIBRARY_NOTES). The token is cached in memory because the sync transport reads it
// synchronously before every request. Never log either value.
import * as SecureStore from 'expo-secure-store';
import { randomHex } from '@khata/core';

const DB_KEY = 'ks.dbkey';
const TOKEN = 'ks.token';
/** Everything "Reset this device" removes: ours plus Track C's PIN, PIN failure counter and biometric switch. */
const ALL_KEYS = [DB_KEY, TOKEN, 'ks.pin', 'ks.pin.fail', 'ks.bio'] as const;

let token: string | null = null;

/**
 * The 32-byte database key as 64 hex chars, created on first start. A SecureStore read error is NOT treated as
 * "missing": making a new key would lock the old data away for good, so the error goes up to the init screen.
 */
export async function loadDbKey(): Promise<string> {
  const existing = await SecureStore.getItemAsync(DB_KEY);
  if (existing && /^[0-9a-f]{64}$/.test(existing)) return existing;
  const hex = randomHex(32);
  await SecureStore.setItemAsync(DB_KEY, hex);
  return hex;
}

export async function loadToken(): Promise<string | null> {
  token = await SecureStore.getItemAsync(TOKEN);
  return token;
}

export function getToken(): string | null {
  return token;
}

export async function saveToken(value: string): Promise<void> {
  await SecureStore.setItemAsync(TOKEN, value);
  token = value;
}

export async function clearAllSecrets(): Promise<void> {
  token = null;
  for (const key of ALL_KEYS) {
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {
      // keep going: the remaining keys must still go
    }
  }
}
