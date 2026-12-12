// Judge and sync API (plan.md 8.7) for Track B's judge and sync screens. Phase 0: stubs except insertDevFixtures.
import { insertDevFixtures as insertFixtureRows, type AuditItem, type IntegrityReport, type SimulateRequest, type StateSummary } from '@khata/core';
import { getEngine } from '@/data/engine';
import { useDataStore } from '@/state/dataStore';
import { useSyncStore } from '@/state/syncStore';

const NOT_YET = 'Not implemented yet (A5)';

export function setForceOffline(on: boolean): void {
  useSyncStore.getState().patch({ forceOffline: on });
}
export function dropNextAck(): void {
  // TODO(A5)
}
export function setFlaky(on: boolean): void {
  void on; // TODO(A5)
}
export async function syncNow(): Promise<{ ok: boolean; pushed: number; pulled: number; duplicates: number; rejected: number; message: string }> {
  return { ok: false, pushed: 0, pulled: 0, duplicates: 0, rejected: 0, message: NOT_YET };
}
export async function replayLastBatch(mode: 'same_batch' | 'new_batch'): Promise<{ ok: boolean; replayed: boolean; applied: number; duplicates: number; rejected: number; message: string }> {
  void mode;
  return { ok: false, replayed: false, applied: 0, duplicates: 0, rejected: 0, message: NOT_YET };
}
export async function simulateOtherCounter(req: SimulateRequest): Promise<{ ok: boolean; message: string }> {
  void req;
  return { ok: false, message: NOT_YET };
}
export function runIntegrityCheck(): IntegrityReport {
  return getEngine().integrity();
}
export function rebuildProjections(): IntegrityReport {
  const r = getEngine().rebuild();
  useDataStore.getState().bump();
  return r;
}
export async function fetchServerSummary(): Promise<StateSummary | null> {
  return null; // TODO(A5)
}
export function setClockSkew(ms: number): void {
  void ms; // TODO(A5)
}
export function getClockInfo(): { deviceNow: number; correctedNow: number; offsetMs: number; skewMs: number; lastHlc: string } {
  const now = Date.now();
  return { deviceNow: now, correctedNow: now, offsetMs: 0, skewMs: 0, lastHlc: getEngine().clock.last() };
}
export function getSyncLog(limit = 50): AuditItem[] {
  return getEngine().q.audit({ category: 'sync', limit });
}
export async function resetDevice(): Promise<void> {
  throw new Error('NOT_IMPLEMENTED: resetDevice (task A5)');
}
/** Dev data. Before A3: writes projection rows directly. From A3 on: the same data through real commands. */
export function insertDevFixtures(): void {
  insertFixtureRows(getEngine().db);
  useDataStore.getState().bump();
}
