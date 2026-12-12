// SyncEngine (plan.md 6.5): when to run core's runSyncCycle, one at a time, with backoff, and what SyncInfo shows.
// Triggers: start, network back, app back in front, 30 s in front, 1.5 s after a local write, manual "Sync now".
// Judge switches live here: Force offline (persisted), Flaky network, Drop next ack.
import { AppState, type AppStateStatus } from 'react-native';
import * as Network from 'expo-network';
import {
  chaosTransport,
  createFetchTransport,
  replayLastBatch as coreReplayLastBatch,
  runSyncCycle,
  type ReplayMode,
  type ReplayResult,
  type SyncChaos,
  type SyncCycleResult,
  type SyncErrorKind,
  type SyncStatus,
  type Transport,
} from '@khata/core';
import { config } from '@/config';
import { getEngine, hasEngine } from '@/data/engine';
import { readAppMeta, writeAppMeta } from '@/db/open';
import { getToken } from '@/db/secrets';
import { t } from '@/i18n';
import { useDataStore } from '@/state/dataStore';
import { useSyncStore } from '@/state/syncStore';
import { deviceNow, setOffsetMs } from './clock';

const FORCE_OFFLINE_KEY = 'app.force_offline';
/** Plan 6.5: 2, 4, 8, 16, 32, 60 s, +/- 20% jitter, reset on success. */
const BACKOFF_MS = [2_000, 4_000, 8_000, 16_000, 32_000, 60_000];
/** Automatic sync stops on these until a manual sync, a new registration or a reset (A4 decision D42). */
const STOP_KINDS: readonly SyncErrorKind[] = ['unauthorized', 'forbidden', 'epoch_changed'];

/** Mutable: the cycle sets dropNextAck back to false once used (A4 decision D40). */
const chaos: SyncChaos = { dropNextAck: false };

const s = {
  started: false,
  forceOffline: false,
  flaky: false,
  /** Optimistic until expo-network answers: a failed request is cheap, a missed sync is not. */
  network: { connected: true, reachable: null as boolean | null },
  syncing: false,
  failures: 0,
  nextAllowedAt: 0,
  stoppedBy: null as SyncErrorKind | null,
  /** Sticky checksum state: 'verified' drops to 'unknown' on a local write; 'mismatch' stays until a match. */
  verified: 'unknown' as 'verified' | 'mismatch' | 'unknown',
  last: null as SyncCycleResult | null,
  lastSyncAt: null as number | null,
  localChecksum: null as string | null,
  serverChecksum: null as string | null,
  again: false,
};

let timer: ReturnType<typeof setTimeout> | null = null;
let timerDue = 0;
let interval: ReturnType<typeof setInterval> | null = null;
let netSub: { remove(): void } | null = null;
let appSub: { remove(): void } | null = null;
/** The cycle or replay in progress. Cycles and replays never overlap (single flight across engine swaps too). */
let busy: Promise<unknown> | null = null;

// ---------- helpers ----------

export function isOffline(): boolean {
  return s.forceOffline || !s.network.connected;
}

export function serverUrl(): string {
  if (!hasEngine()) return config.defaultServerUrl;
  return getEngine().meta.get('server_url') ?? config.defaultServerUrl;
}

function isRegistered(): boolean {
  return hasEngine() && getToken() !== null && getEngine().meta.get('registered') === '1';
}

function makeTransport(): Transport {
  const inner = createFetchTransport({ baseUrl: serverUrl(), token: getToken, timeoutMs: config.requestTimeoutMs });
  return chaosTransport(inner, { flaky: () => s.flaky });
}

function backoffMs(failures: number): number {
  const base = BACKOFF_MS[Math.min(failures, BACKOFF_MS.length) - 1] ?? 60_000;
  return Math.round(base * (0.8 + Math.random() * 0.4));
}

function bump(): void {
  useDataStore.getState().bump();
}

async function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  while (busy) {
    try {
      await busy;
    } catch {
      // the next caller still runs
    }
  }
  const p = fn();
  busy = p;
  try {
    return await p;
  } finally {
    if (busy === p) busy = null;
    if (s.again) {
      s.again = false;
      scheduleSync(0);
    }
  }
}

/** Resolves when no cycle or replay is running (used before closing the database). */
export async function whenSyncIdle(): Promise<void> {
  while (busy) {
    try {
      await busy;
    } catch {
      // idle is all we wait for
    }
  }
}

function failedResult(error: SyncErrorKind, message: string): SyncCycleResult {
  return {
    ok: false,
    pushed: 0,
    applied: 0,
    pulled: 0,
    duplicates: 0,
    rejected: 0,
    epochChanged: error === 'epoch_changed',
    checksumMatch: null,
    serverChecksum: null,
    localChecksum: null,
    checksumAtSeq: null,
    clockOffsetMs: null,
    newConflictIds: [],
    error,
    message,
  };
}

const notRegisteredMessage = () => t('sync.notRegistered', 'This phone is not connected to a shop yet: Settings > Server and sync > Connect');
const epochMessage = () => t('sync.serverReset', 'Server was reset: reset this device (Judge panel) and connect again');

// ---------- SyncInfo ----------

function statusOf(registered: boolean, pending: number): SyncStatus {
  if (!registered) return 'unregistered';
  if (s.syncing) return 'syncing';
  if (isOffline()) return 'offline';
  if (s.stoppedBy) return 'error';
  const last = s.last;
  if (last && !last.ok && last.error !== 'busy') {
    if (last.error === 'offline') return 'offline';
    if ((last.error === 'network' || last.error === 'timeout') && s.network.reachable === false) return 'offline';
    return 'error';
  }
  if (s.verified === 'mismatch') return 'mismatch';
  if (s.verified === 'verified' && pending === 0) return 'verified';
  return 'idle';
}

/** Recompute SyncInfo (counts from the op log, status from the last cycle), publish it; returns the pending count. */
export function refreshSyncInfo(): number {
  if (!hasEngine()) return 0;
  const e = getEngine();
  const c = e.db.get<{ p: number; r: number }>(
    "SELECT (SELECT COUNT(*) FROM ops WHERE sync_status = 'pending') AS p, (SELECT COUNT(*) FROM ops WHERE sync_status = 'rejected') AS r",
  );
  const pending = c?.p ?? 0;
  const registered = isRegistered();
  const status = statusOf(registered, pending);
  const last = s.last;
  let lastError: string | null = null;
  if (s.stoppedBy === 'epoch_changed') lastError = epochMessage();
  else if (last && !last.ok && last.error !== 'offline' && last.error !== 'busy') lastError = last.message;
  const cursor = Number(e.meta.get('sync_cursor') ?? '0');
  useSyncStore.getState().patch({
    status,
    pendingCount: pending,
    rejectedCount: c?.r ?? 0,
    lastSyncAt: s.lastSyncAt,
    lastError,
    cursor: Number.isSafeInteger(cursor) ? cursor : 0,
    localChecksum: s.localChecksum ?? '',
    serverChecksum: s.serverChecksum,
    forceOffline: s.forceOffline,
    registered,
    shopName: e.meta.get('shop_name'),
    deviceId: e.deviceId,
    deviceName: e.deviceName,
    serverUrl: serverUrl(),
  });
  return pending;
}

// ---------- cycles ----------

function afterCycle(r: SyncCycleResult): void {
  if (r.clockOffsetMs !== null) setOffsetMs(r.clockOffsetMs);
  s.last = r;
  if (r.serverChecksum !== null) s.serverChecksum = r.serverChecksum;
  if (r.localChecksum !== null) s.localChecksum = r.localChecksum;
  if (r.ok) {
    s.failures = 0;
    s.nextAllowedAt = 0;
    s.stoppedBy = null;
    s.lastSyncAt = Date.now();
    if (r.checksumMatch === true) s.verified = 'verified';
    else if (r.checksumMatch === false) s.verified = 'mismatch';
    else if (s.verified === 'verified') s.verified = 'unknown';
  } else if (r.error === 'offline' || r.error === 'busy') {
    // nothing was sent: no backoff
  } else if (r.error && STOP_KINDS.includes(r.error)) {
    s.stoppedBy = r.error;
  } else {
    s.failures++;
    const wait = backoffMs(s.failures);
    s.nextAllowedAt = Date.now() + wait;
    scheduleSync(wait);
  }
  const moved = r.pushed > 0 || r.pulled > 0 || r.newConflictIds.length > 0;
  const logged = !r.ok && r.error !== 'offline' && r.error !== 'busy';
  if (moved || logged) bump();
}

async function cycle(manual: boolean): Promise<SyncCycleResult> {
  if (!hasEngine()) return failedResult('internal', 'App is not ready');
  const engine = getEngine();
  if (!isRegistered()) {
    refreshSyncInfo();
    return failedResult('unauthorized', notRegisteredMessage());
  }
  if (s.stoppedBy === 'epoch_changed') {
    refreshSyncInfo();
    return failedResult('epoch_changed', epochMessage());
  }
  // "Syncing" only when the user can expect something: a tap, changes to send, or the first cycle (initial pull).
  // The quiet 30 s poll keeps the current status, so the chip does not flicker.
  const pending = refreshSyncInfo();
  s.syncing = manual || pending > 0 || s.last === null;
  if (s.syncing) refreshSyncInfo();
  let r: SyncCycleResult;
  try {
    r = await runSyncCycle(engine, makeTransport(), { now: deviceNow, isOffline, chaos });
  } finally {
    s.syncing = false;
  }
  // A reset during the cycle replaced the engine: its result belongs to the old database.
  if (!hasEngine() || getEngine().db !== engine.db) return r;
  afterCycle(r);
  refreshSyncInfo();
  return r;
}

/** Automatic triggers: skip when not registered, stopped, offline or backing off; coalesce while a cycle runs. */
function autoSync(): void {
  if (!hasEngine()) return;
  if (!isRegistered() || s.stoppedBy || isOffline()) {
    refreshSyncInfo();
    return;
  }
  const wait = s.nextAllowedAt - Date.now();
  if (wait > 0) {
    scheduleSync(wait);
    return;
  }
  if (busy) {
    s.again = true;
    return;
  }
  void exclusive(() => cycle(false));
}

/** Ask for a sync soon. Safe to call after every write: an earlier pending request is kept. */
export function scheduleSync(delayMs = 1500): void {
  const due = Date.now() + Math.max(0, delayMs);
  if (timer && timerDue <= due) return;
  if (timer) clearTimeout(timer);
  timerDue = due;
  timer = setTimeout(() => {
    timer = null;
    autoSync();
  }, Math.max(0, delayMs));
}

/** Manual "Sync now": ignores backoff and a stopped state (the user may have fixed the cause); respects offline. */
export function syncNowManual(): Promise<SyncCycleResult> {
  if (s.stoppedBy !== 'epoch_changed') s.stoppedBy = null;
  s.nextAllowedAt = 0;
  return exclusive(() => cycle(true));
}

export function replayLast(mode: ReplayMode): Promise<ReplayResult> {
  return exclusive(async () => {
    const engine = getEngine();
    const r = await coreReplayLastBatch(engine, makeTransport(), mode, { now: deviceNow, isOffline });
    if (r.epochChanged) s.stoppedBy = 'epoch_changed';
    bump();
    refreshSyncInfo();
    return r;
  });
}

/** A local write happened: the last "Verified" no longer covers everything, and the new op should go out soon. */
export function noteLocalWrite(): void {
  if (s.verified === 'verified') s.verified = 'unknown';
  refreshSyncInfo();
  scheduleSync(1500);
}

// ---------- judge switches ----------

export function setForceOffline(on: boolean): void {
  s.forceOffline = on;
  if (hasEngine()) writeAppMeta(getEngine().db, FORCE_OFFLINE_KEY, on ? '1' : '0');
  if (!on) {
    s.failures = 0;
    s.nextAllowedAt = 0;
    scheduleSync(0);
  }
  refreshSyncInfo();
}

export function setFlaky(on: boolean): void {
  s.flaky = on;
  if (!on && s.failures > 0) {
    // Back to a good network: retry now instead of waiting out the backoff.
    s.failures = 0;
    s.nextAllowedAt = 0;
    scheduleSync(0);
  }
}

export function dropNextAck(): void {
  chaos.dropNextAck = true;
}

export function getSwitches(): { forceOffline: boolean; flaky: boolean; dropNextAck: boolean } {
  return { forceOffline: s.forceOffline, flaky: s.flaky, dropNextAck: chaos.dropNextAck === true };
}

/** After a (re-)registration: forget failures, stops and the old checksum state. */
export function resetSyncState(): void {
  s.failures = 0;
  s.nextAllowedAt = 0;
  s.stoppedBy = null;
  s.verified = 'unknown';
  s.last = null;
  s.lastSyncAt = null;
  s.localChecksum = null;
  s.serverChecksum = null;
  s.again = false;
}

// ---------- lifecycle ----------

function onNetwork(e: { isConnected?: boolean; isInternetReachable?: boolean | null }): void {
  const wasUsable = s.network.connected && s.network.reachable !== false;
  s.network = { connected: e.isConnected !== false, reachable: e.isInternetReachable ?? null };
  const usable = s.network.connected && s.network.reachable !== false;
  if (usable && !wasUsable) {
    s.failures = 0;
    s.nextAllowedAt = 0;
    scheduleSync(0);
  }
  refreshSyncInfo();
}

function onAppState(next: AppStateStatus): void {
  if (next === 'active') scheduleSync(0);
}

export function startSyncEngine(): void {
  if (s.started) {
    refreshSyncInfo();
    scheduleSync(500);
    return;
  }
  s.started = true;
  if (hasEngine()) s.forceOffline = readAppMeta(getEngine().db, FORCE_OFFLINE_KEY) === '1';
  netSub = Network.addNetworkStateListener(onNetwork);
  Network.getNetworkStateAsync()
    .then(onNetwork)
    .catch(() => undefined);
  appSub = AppState.addEventListener('change', onAppState);
  interval = setInterval(() => {
    if (AppState.currentState === 'active') autoSync();
  }, config.syncIntervalMs);
  refreshSyncInfo();
  scheduleSync(500);
}

/** Stop every trigger and forget the switches. A running cycle finishes: await whenSyncIdle() after this. */
export function stopSyncEngine(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  if (interval) clearInterval(interval);
  interval = null;
  netSub?.remove();
  netSub = null;
  appSub?.remove();
  appSub = null;
  s.started = false;
  s.forceOffline = false;
  s.flaky = false;
  chaos.dropNextAck = false;
  resetSyncState();
}
