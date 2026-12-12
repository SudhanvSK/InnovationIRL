// initApp(): runs once before the first screen renders (app/_layout.tsx).
// Phase 0: random source, open + migrate DB, device id/name, engine. A5 adds the SQLCipher key and the SyncEngine.
import * as Crypto from 'expo-crypto';
import { createLocalEngine, migrateDevice, newDeviceId, setRandomSource } from '@khata/core';
import { config } from '@/config';
import { openDeviceDb } from '@/db/open';
import { hasEngine, setEngine } from '@/data/engine';
import { useAppStore } from '@/state/appStore';
import { useSyncStore } from '@/state/syncStore';
import { startSyncEngine } from '@/sync/engine';

let started: Promise<void> | null = null;

export function initApp(): Promise<void> {
  started ??= doInit();
  return started;
}

async function doInit(): Promise<void> {
  if (hasEngine()) return;
  setRandomSource((n) => Crypto.getRandomBytes(n));
  const db = openDeviceDb(config.dbName);
  // TODO(A5): PRAGMA key from SecureStore 'ks.dbkey' before anything else, then PRAGMA cipher_version.
  migrateDevice(db);

  const read = (key: string) => db.get<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key])?.value ?? null;
  const write = (key: string, value: string) => db.run('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [key, value]);
  let deviceId = read('device_id');
  if (!deviceId) {
    deviceId = newDeviceId();
    write('device_id', deviceId);
  }
  const deviceName = read('device_name') ?? 'Counter 1';
  const serverUrl = read('server_url') ?? config.defaultServerUrl;

  const engine = createLocalEngine({ db, deviceId, deviceName, now: () => Date.now() });
  setEngine(engine);
  useSyncStore.getState().patch({ deviceId, deviceName, serverUrl, registered: read('registered') === '1', shopName: read('shop_name') });
  useAppStore.getState().setReady(read('onboarded') === '1');
  startSyncEngine();
}
