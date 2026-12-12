// Holds the single LocalEngine created by initApp(). Only @/data, @/domain, @/sync and app-init use it.
import { createLocalEngine, type EngineEvent, type LocalEngine, type SqlDb } from '@khata/core';
import { useDataStore } from '@/state/dataStore';
import { correctedNow } from '@/sync/clock';

let current: LocalEngine | null = null;

export function setEngine(engine: LocalEngine): void {
  current = engine;
}

export function getEngine(): LocalEngine {
  if (!current) throw new Error('Engine not ready: initApp() has not finished');
  return current;
}

export function hasEngine(): boolean {
  return current !== null;
}

/** The app's engine: time = phone clock + judge skew + offset learned from the server (plan.md 6.1). */
export function openEngine(db: SqlDb, deviceId: string, deviceName: string): LocalEngine {
  const engine = createLocalEngine({ db, deviceId, deviceName, now: correctedNow });
  current = engine;
  return engine;
}

/** The device name is fixed per engine (own device row, names in pulled lists): a new name needs a new engine. */
export function renameDevice(name: string): void {
  const e = getEngine();
  if (e.deviceName === name) return;
  e.meta.set('device_name', name);
  openEngine(e.db, e.deviceId, name);
}

export function clearEngine(): void {
  current = null;
}

/** History row that is not an op (security events). Best effort: never blocks the lock screen or a sync. */
export function logAppEvent(e: EngineEvent): void {
  if (!current) return;
  try {
    current.logEvent(e);
    useDataStore.getState().bump();
  } catch {
    // logging must not break the caller
  }
}
