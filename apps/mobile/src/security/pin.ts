import * as SecureStore from 'expo-secure-store';
import { pbkdf2Hex, randomHex } from '@khata/core';

const PIN_KEY = 'ks.pin';
const FAIL_KEY = 'ks.pin.fail';
const PIN_REGEX = /^\d{4,6}$/;
const PBKDF2_ITERATIONS = 5000;
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 30_000;

type PinRecord = {
  v: 1;
  len: number;
  salt: string;
  iter: number;
  hash: string;
};

type FailRecord = {
  count: number;
  until: number;
};

function parsePinRecord(raw: string | null): PinRecord | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PinRecord>;
    if (
      parsed.v === 1 &&
      typeof parsed.len === 'number' &&
      parsed.len >= 4 &&
      parsed.len <= 6 &&
      typeof parsed.salt === 'string' &&
      typeof parsed.iter === 'number' &&
      parsed.iter > 0 &&
      typeof parsed.hash === 'string'
    ) {
      return parsed as PinRecord;
    }
    return null;
  } catch {
    return null;
  }
}

function parseFailRecord(raw: string | null): FailRecord {
  if (!raw) return { count: 0, until: 0 };
  try {
    const parsed = JSON.parse(raw) as Partial<FailRecord>;
    return {
      count: typeof parsed.count === 'number' && parsed.count >= 0 ? parsed.count : 0,
      until: typeof parsed.until === 'number' && parsed.until >= 0 ? parsed.until : 0,
    };
  } catch {
    return { count: 0, until: 0 };
  }
}

async function readPinRecord(): Promise<PinRecord | null> {
  try {
    return parsePinRecord(await SecureStore.getItemAsync(PIN_KEY));
  } catch {
    return null;
  }
}

async function readFailRecord(): Promise<FailRecord> {
  try {
    return parseFailRecord(await SecureStore.getItemAsync(FAIL_KEY));
  } catch {
    return { count: 0, until: 0 };
  }
}

async function clearFailRecord(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(FAIL_KEY);
  } catch {
    // ignore cleanup error
  }
}

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hasPin(): Promise<boolean> {
  return (await readPinRecord()) !== null;
}

export async function setPin(pin: string): Promise<void> {
  if (!PIN_REGEX.test(pin)) {
    throw new Error('PIN must be 4 to 6 digits');
  }
  const salt = randomHex(16);
  const hash = pbkdf2Hex(pin, salt, PBKDF2_ITERATIONS);
  const record: PinRecord = {
    v: 1,
    len: pin.length,
    salt,
    iter: PBKDF2_ITERATIONS,
    hash,
  };
  await SecureStore.setItemAsync(PIN_KEY, JSON.stringify(record));
  await clearFailRecord();
}

export async function getPinLength(): Promise<number | null> {
  const record = await readPinRecord();
  return record ? record.len : null;
}

export async function getLockoutRemainingMs(): Promise<number> {
  const fail = await readFailRecord();
  const remaining = fail.until - Date.now();
  return remaining > 0 ? remaining : 0;
}

export async function verifyPin(
  pin: string,
): Promise<{ ok: boolean; attemptsLeft: number; lockedForMs: number }> {
  const now = Date.now();
  const fail = await readFailRecord();
  if (fail.until > now) {
    return { ok: false, attemptsLeft: 0, lockedForMs: fail.until - now };
  }

  const record = await readPinRecord();
  if (!record) {
    return { ok: false, attemptsLeft: MAX_ATTEMPTS, lockedForMs: 0 };
  }

  const candidate = pbkdf2Hex(pin, record.salt, record.iter);
  if (safeEqualHex(candidate, record.hash)) {
    await clearFailRecord();
    return { ok: true, attemptsLeft: MAX_ATTEMPTS, lockedForMs: 0 };
  }

  const nextCount = fail.count + 1;
  if (nextCount >= MAX_ATTEMPTS) {
    const nextFail: FailRecord = { count: 0, until: now + LOCKOUT_MS };
    try {
      await SecureStore.setItemAsync(FAIL_KEY, JSON.stringify(nextFail));
    } catch {
      // ignore storage write failure after computing lockout
    }
    return { ok: false, attemptsLeft: 0, lockedForMs: LOCKOUT_MS };
  }

  const nextFail: FailRecord = { count: nextCount, until: 0 };
  try {
    await SecureStore.setItemAsync(FAIL_KEY, JSON.stringify(nextFail));
  } catch {
    // ignore storage write failure
  }
  return { ok: false, attemptsLeft: MAX_ATTEMPTS - nextCount, lockedForMs: 0 };
}

export async function changePin(oldPin: string, newPin: string): Promise<boolean> {
  const check = await verifyPin(oldPin);
  if (!check.ok) return false;
  await setPin(newPin);
  return true;
}
