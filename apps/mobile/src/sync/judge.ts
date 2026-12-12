// Judge and sync API (plan.md 8.7) for Track B's judge and sync screens.
import {
  insertDevFixtures as insertFixtureOps,
  SimulateResponse,
  StateSummary,
  type AuditItem,
  type IntegrityReport,
  type SimulateRequest,
} from '@khata/core';
import { resetApp } from '@/app-init';
import { getEngine } from '@/data/engine';
import { getToken } from '@/db/secrets';
import { t } from '@/i18n';
import { useDataStore } from '@/state/dataStore';
import { correctedNow, deviceNow, getClockState, setSkewMs } from './clock';
import {
  dropNextAck as engineDropNextAck,
  isOffline,
  noteLocalWrite,
  replayLast,
  scheduleSync,
  serverUrl,
  setFlaky as engineSetFlaky,
  setForceOffline as engineSetForceOffline,
  syncNowManual,
} from './engine';
import { requestJson } from './transport';

export function setForceOffline(on: boolean): void {
  engineSetForceOffline(on);
}

export function dropNextAck(): void {
  engineDropNextAck();
}

export function setFlaky(on: boolean): void {
  engineSetFlaky(on);
}

export async function syncNow(): Promise<{ ok: boolean; pushed: number; pulled: number; duplicates: number; rejected: number; message: string }> {
  const r = await syncNowManual();
  return { ok: r.ok, pushed: r.pushed, pulled: r.pulled, duplicates: r.duplicates, rejected: r.rejected, message: r.message };
}

export async function replayLastBatch(mode: 'same_batch' | 'new_batch'): Promise<{ ok: boolean; replayed: boolean; applied: number; duplicates: number; rejected: number; message: string }> {
  const r = await replayLast(mode);
  return { ok: r.ok, replayed: r.replayed, applied: r.applied, duplicates: r.duplicates, rejected: r.rejected, message: r.message };
}

/** Server-side "other counter" op. Bypasses Force offline on purpose; this phone pulls it on its next sync. */
export async function simulateOtherCounter(req: SimulateRequest): Promise<{ ok: boolean; message: string }> {
  const token = getToken();
  if (!token) return { ok: false, message: t('sync.notRegistered', 'This phone is not connected to a shop yet: Settings > Server and sync > Connect') };
  const res = await requestJson(`${serverUrl()}/v1/dev/simulate`, { method: 'POST', token, body: req }, SimulateResponse);
  if (!res.ok) return { ok: false, message: res.message };
  scheduleSync(300);
  return { ok: true, message: res.data.message };
}

export function runIntegrityCheck(): IntegrityReport {
  return getEngine().integrity();
}

export function rebuildProjections(): IntegrityReport {
  const r = getEngine().rebuild();
  useDataStore.getState().bump();
  return r;
}

/** GET /v1/state/summary. null when offline (Force offline included), not registered, or the request failed. */
export async function fetchServerSummary(): Promise<StateSummary | null> {
  const token = getToken();
  if (!token || isOffline()) return null;
  const res = await requestJson(`${serverUrl()}/v1/state/summary`, { method: 'GET', token }, StateSummary);
  return res.ok ? res.data : null;
}

export function setClockSkew(ms: number): void {
  setSkewMs(ms);
}

export function getClockInfo(): { deviceNow: number; correctedNow: number; offsetMs: number; skewMs: number; lastHlc: string } {
  const c = getClockState();
  return { deviceNow: deviceNow(), correctedNow: correctedNow(), offsetMs: c.offsetMs, skewMs: c.skewMs, lastHlc: getEngine().clock.last() };
}

export function getSyncLog(limit = 50): AuditItem[] {
  return getEngine().q.audit({ category: 'sync', limit });
}

/** Wipe the local DB and secure keys, back to setup (same as Settings > Wipe). */
export async function resetDevice(): Promise<void> {
  await resetApp();
}

/** Dev data through real commands (8 products, 5 customers, 10 entries): real ops that sync. Idempotent. */
export function insertDevFixtures(): void {
  insertFixtureOps(getEngine().db, correctedNow());
  useDataStore.getState().bump();
  noteLocalWrite();
}
