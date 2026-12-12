// Contract: plan.md section 8.3 (server to console page). Frozen after Phase 0.
export type ConsoleEvent =
  | { kind: 'batch'; shopId: string; deviceId: string; deviceName: string; batchId: string; opCount: number; applied: number; duplicates: number; rejected: number; replayed: boolean; at: number }
  | { kind: 'op'; shopId: string; deviceId: string; opId: string; type: string; status: 'applied' | 'duplicate' | 'rejected'; serverSeq: number | null; code: string | null; summary: string; at: number } // summary: masked, no names or phones
  | { kind: 'pull'; shopId: string; deviceId: string; after: number; count: number; at: number }
  | { kind: 'conflict'; shopId: string; conflictId: string; conflictKind: string; summary: string; at: number }
  | { kind: 'checksum'; shopId: string; atSeq: number; value: string; at: number }
  | { kind: 'device'; shopId: string; deviceId: string; deviceName: string; event: 'registered' | 'revoked' | 'seen'; at: number }
  | { kind: 'clock_skew'; shopId: string; deviceId: string; skewMs: number; at: number }
  | { kind: 'scenario'; runId: string; scenarioId: string; title: string; status: 'running' | 'pass' | 'fail'; detail: string; at: number };

export type ConsoleEventKind = ConsoleEvent['kind'];
