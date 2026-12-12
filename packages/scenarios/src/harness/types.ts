// Scenario harness API (Track A task A6). Track D writes scenarios against these types (D11).
// A scenario is a script over virtual phones (the real core LocalEngine on node:sqlite) that sync with a real server
// over HTTP: in-process by default, or a live URL (`npm run scenarios -- --url https://...`).
import type { IntegrityReport, LocalEngine, Op, PushResponse, StateSummary, SyncCycleResult } from '@khata/core';

export type Scenario = {
  /** 'S01' .. 'S10': unique, the registry is sorted by it. */
  id: string;
  /** One line, plain words; shown in the runner table and on the console. */
  title: string;
  /** Throw (or let h.expect throw) to fail. Must call h.assertConverged at least once, or the run fails. */
  run(h: Harness): Promise<void>;
};

export interface Harness {
  /** A new virtual phone registered with this scenario's own throwaway shop (made on the first call). */
  newDevice(name: string): Promise<SimDevice>;
  /** Sync each device in order, twice; every cycle must succeed (devices must be online and not flaky). */
  syncAll(devices: SimDevice[]): Promise<void>;
  /** All devices and the server have the same checksum, nothing pending, cursor at the server's last seq,
   *  zero integrity mismatches. Returns the checksum. */
  assertConverged(devices: SimDevice[]): Promise<string>;
  /** Fails the scenario with `message` when cond is false. */
  expect(cond: boolean, message: string): void;
  /** Deep equality (node:util isDeepStrictEqual); the failure shows both values. */
  expectEqual<T>(actual: T, expected: T, message: string): void;
  /** GET /v1/state/summary for this scenario's shop (checksum, counts, devices). */
  serverSummary(): Promise<StateSummary>;
  /** A progress line: printed by the runner and sent as a 'running' event (console). No real names or phones. */
  log(message: string): void;
}

export interface SimDevice {
  name: string;
  deviceId: string;
  /** Plan 8.5 write functions (same names as @/domain), e.g. d.cmd.recordSale({...}). They never throw: check .ok. */
  cmd: LocalEngine['cmd'];
  /** Plan 8.6 reads as plain functions without "use", e.g. d.q.customer(id), d.q.conflicts('open'). */
  q: LocalEngine['q'];
  /** Judge "Force offline": sync() sends nothing and returns { ok: false, error: 'offline' }. */
  offline(): void;
  online(): void;
  /** The next push reaches the server (applied there) but its answer is dropped: sync() returns error 'ack_lost'. */
  dropNextAck(): void;
  /** Judge "Flaky network": half of the requests fail, before or after reaching the server (seeded, repeatable). */
  setFlaky(on: boolean): void;
  /** Moves this phone's clock by ms (negative = behind). The offset learned at the next sync corrects new ops. */
  setClockSkew(ms: number): void;
  /** One sync cycle (push, pull, checksum). Never throws; returns { ok: false } when offline or on errors. */
  sync(): Promise<SyncCycleResult>;
  /** POST /v1/sync/push with these ops as one new batch, straight to the server (ignores offline, flaky, dropNextAck).
   *  For malformed-op scenarios: does not mark local ops. Throws if the request itself fails. */
  pushRaw(ops: unknown[]): Promise<PushResponse>;
  /** This device's unsynced ops, in local order. */
  pendingOps(): Op[];
  /** Every op this device holds (own and pulled), in local order. */
  exportOps(): Op[];
  /** Judge "Replay last batch": resends the last stored push. Throws if it fails (nothing stored yet, offline). */
  replayLastBatch(mode: 'same_batch' | 'new_batch'): Promise<PushResponse>;
  checksum(): string;
  integrity(): IntegrityReport;
}

/** One runner event. `npm run scenarios -- --json` prints one per line (Track B's console button reads them). */
export type ScenarioEvent = { scenarioId: string; title: string; status: 'running' | 'pass' | 'fail'; detail: string };
