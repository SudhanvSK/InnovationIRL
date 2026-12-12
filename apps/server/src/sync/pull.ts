// GET /v1/sync/pull?after=&limit= (plan.md 6.4). Implemented in task A2.
import type { ServerDb } from '../db/db';

export function handlePull(db: ServerDb, auth: { deviceId: string; shopId: string }, query: { after?: string; limit?: string }): { status: number; json: unknown } {
  void db;
  void auth;
  void query;
  throw new Error('NOT_IMPLEMENTED: handlePull (task A2)');
}
