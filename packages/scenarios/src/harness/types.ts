// Scenario harness API (Track A task A6). Track D writes scenarios against these types (D11).
import type { IntegrityReport, LocalEngine, Op, PushResponse, StateSummary, SyncCycleResult } from '@khata/core';

export type Scenario = { id: string; title: string; run(h: Harness): Promise<void> };

export interface Harness {
  /** Fresh shop per scenario, device registered. */
  newDevice(name: string): Promise<SimDevice>;
  /** Sync each device in order, twice. */
  syncAll(devices: SimDevice[]): Promise<void>;
  /** All devices and the server have the same checksum; returns it. */
  assertConverged(devices: SimDevice[]): Promise<string>;
  expect(cond: boolean, message: string): void;
  expectEqual<T>(actual: T, expected: T, message: string): void;
  serverSummary(): Promise<StateSummary>;
  log(message: string): void;
}

export interface SimDevice {
  name: string;
  deviceId: string;
  cmd: LocalEngine['cmd'];
  q: LocalEngine['q'];
  offline(): void;
  online(): void;
  dropNextAck(): void;
  setClockSkew(ms: number): void;
  /** Returns { ok: false } when offline. */
  sync(): Promise<SyncCycleResult>;
  /** For malformed-op scenarios (does not mark local ops). */
  pushRaw(ops: unknown[]): Promise<PushResponse>;
  /** This device's unsynced ops, in local order. */
  pendingOps(): Op[];
  replayLastBatch(mode: 'same_batch' | 'new_batch'): Promise<PushResponse>;
  checksum(): string;
  integrity(): IntegrityReport;
}

export type ScenarioEvent = { scenarioId: string; title: string; status: 'running' | 'pass' | 'fail'; detail: string };
