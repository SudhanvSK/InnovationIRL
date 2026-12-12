// POST /v1/sync/push (plan.md 6.3). Implemented in task A2.
import type { OpResult } from '@khata/core';
import type { ServerDb } from '../db/db';

export function handlePush(db: ServerDb, auth: { deviceId: string; shopId: string }, body: unknown): { status: number; json: unknown } {
  void db;
  void auth;
  void body;
  throw new Error('NOT_IMPLEMENTED: handlePush (task A2)');
}

/** Validate and apply ops without storing a batch (used by simulate and seed scripts). */
export function processOps(db: ServerDb, shopId: string, authorDeviceId: string, rawOps: unknown[], batchId: string): OpResult[] {
  void db;
  void shopId;
  void authorDeviceId;
  void rawOps;
  void batchId;
  throw new Error('NOT_IMPLEMENTED: processOps (task A2)');
}
