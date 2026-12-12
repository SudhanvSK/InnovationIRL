// Holds the single LocalEngine created by initApp(). Only @/data, @/domain, @/sync and app-init use it.
import type { LocalEngine } from '@khata/core';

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
