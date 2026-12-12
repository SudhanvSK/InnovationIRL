// Sync client (plan.md 4.3, 4.4, 6.5). Implemented in task A4.
import type { PullResponse, PushRequest, PushResponse } from '../model/api';
import type { LocalEngine } from '../local/engine';

export interface Transport {
  push(req: PushRequest): Promise<PushResponse>;
  pull(after: number, limit: number): Promise<PullResponse>;
}

export type SyncEvent = { kind: 'push' | 'pull' | 'checksum' | 'error'; message: string };

export type SyncCycleOptions = {
  now: () => number;
  onEvent?: (e: SyncEvent) => void;
  isOffline?: () => boolean;
  chaos?: { dropNextAck?: boolean };
};

export type SyncCycleResult = {
  ok: boolean;
  pushed: number;
  pulled: number;
  duplicates: number;
  rejected: number;
  epochChanged: boolean;
  checksumMatch: boolean | null;
  serverChecksum: string | null;
  message: string;
};

/** Thrown by the dropNextAck chaos hook after the server applied a push but before results are stored. */
export class LostAckError extends Error {
  constructor() {
    super('Ack lost (simulated)');
    this.name = 'LostAckError';
  }
}

export async function runSyncCycle(engine: LocalEngine, transport: Transport, opts: SyncCycleOptions): Promise<SyncCycleResult> {
  void engine;
  void transport;
  void opts;
  throw new Error('NOT_IMPLEMENTED: runSyncCycle (task A4)');
}
