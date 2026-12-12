// initApp(): runs once before the first screen renders (app/_layout.tsx).
// Order: random source -> secrets (DB key, token) -> open the DB with the SQLCipher key -> migrate -> device id and
// name -> engine -> stores -> SyncEngine -> auto-lock. resetApp() wipes the phone and runs initApp() again.
import { AppState, type AppStateStatus } from 'react-native';
import * as Crypto from 'expo-crypto';
import { migrateDevice, newDeviceId, setRandomSource } from '@khata/core';
import { config } from '@/config';
import { clearEngine, hasEngine, logAppEvent, openEngine } from '@/data/engine';
import { deleteDeviceDb, openDeviceDb, readAppMeta, writeAppMeta, type DeviceDb } from '@/db/open';
import { clearAllSecrets, loadDbKey, loadToken } from '@/db/secrets';
import { hasPin } from '@/security/pin';
import { useAppStore } from '@/state/appStore';
import { useDataStore } from '@/state/dataStore';
import { initialSyncInfo, useSyncStore } from '@/state/syncStore';
import { setOffsetMs, setSkewMs } from '@/sync/clock';
import { startSyncEngine, stopSyncEngine, whenSyncIdle } from '@/sync/engine';

let started: Promise<void> | null = null;
let db: DeviceDb | null = null;
let autoLockStarted = false;
const security = { cipherVersion: null as string | null, pinSet: false };

export function initApp(): Promise<void> {
  started ??= doInit().catch((e: unknown) => {
    started = null; // allow "Try again"
    throw e;
  });
  return started;
}

async function doInit(): Promise<void> {
  if (hasEngine()) return;
  setRandomSource((n) => Crypto.getRandomBytes(n));
  const [keyHex] = await Promise.all([loadDbKey(), loadToken()]);
  db = openDeviceDb(config.dbName, keyHex);
  migrateDevice(db);

  let deviceId = readAppMeta(db, 'device_id');
  if (!deviceId) {
    deviceId = newDeviceId();
    writeAppMeta(db, 'device_id', deviceId);
  }
  const deviceName = readAppMeta(db, 'device_name') ?? 'Counter 1';
  const offset = Number(readAppMeta(db, 'clock_offset_ms') ?? '0');
  setOffsetMs(Number.isFinite(offset) ? offset : 0);
  openEngine(db, deviceId, deviceName);

  security.cipherVersion = db.cipherVersion;
  security.pinSet = await hasPin().catch(() => false);
  const onboarded = readAppMeta(db, 'onboarded') === '1';
  // A release build (APK) opens locked after a cold start (kill, reopen). Expo Go reloads during development do not.
  if (onboarded && security.pinSet && !__DEV__) useAppStore.getState().lock();
  useAppStore.getState().setReady(onboarded);
  startSyncEngine();
  startAutoLock();
}

/** Encryption and PIN facts for getPrivacyInfo() (synchronous, so cached here). */
export function getSecurityState(): { cipherVersion: string | null; pinSet: boolean } {
  return { ...security };
}

export function notePinSet(): void {
  security.pinSet = true;
}

/** Auto-lock (plan A5): back in front after more than 60 s in the background shows the lock screen. */
function startAutoLock(): void {
  if (autoLockStarted) return;
  autoLockStarted = true;
  let backgroundAt: number | null = null;
  AppState.addEventListener('change', (next: AppStateStatus) => {
    if (next === 'background') {
      backgroundAt = Date.now();
      hasPin()
        .then((v) => {
          security.pinSet = v;
        })
        .catch(() => undefined);
      return;
    }
    if (next !== 'active' || backgroundAt === null) return;
    const away = Date.now() - backgroundAt;
    backgroundAt = null;
    const app = useAppStore.getState();
    if (away <= config.autoLockMs || !app.ready || !app.onboarded || app.locked || !security.pinSet) return;
    app.lock();
    logAppEvent({ category: 'security', action: 'security.locked', summary: `Locked after ${Math.round(away / 1000)} s in the background` });
  });
}

/**
 * "Reset this device" / "Wipe local data": stop syncing, close and delete the database, delete every secure key,
 * then start fresh (new device id, setup screen). Data already on the server stays there.
 */
export async function resetApp(): Promise<void> {
  stopSyncEngine();
  await whenSyncIdle();
  useAppStore.getState().reset();
  try {
    clearEngine();
    if (db) {
      try {
        db.close();
      } catch {
        // deleting the file is what matters
      }
      db = null;
    }
    deleteDeviceDb(config.dbName);
    await clearAllSecrets();
    setSkewMs(0);
    setOffsetMs(0);
    security.cipherVersion = null;
    security.pinSet = false;
    useSyncStore.getState().patch(initialSyncInfo);
    useDataStore.getState().bump();
    started = null;
    await initApp();
  } catch (e) {
    useAppStore.getState().setInitError(e instanceof Error ? e.message : String(e));
    throw e;
  }
}
