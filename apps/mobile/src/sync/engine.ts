// SyncEngine (A5): triggers, single flight, backoff, force offline, chaos hooks. Phase 0: no-op scheduler.
let timer: ReturnType<typeof setTimeout> | null = null;

/** Ask for a sync soon (debounced). Safe to call after every write. */
export function scheduleSync(delayMs = 1500): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    // TODO(A5): run one sync cycle
  }, delayMs);
}

export function startSyncEngine(): void {
  // TODO(A5): network listener, AppState listener, 30 s interval
}

export function stopSyncEngine(): void {
  if (timer) clearTimeout(timer);
  timer = null;
}
