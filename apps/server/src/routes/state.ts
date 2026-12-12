// State summary route: GET /v1/state/summary (Task B5).
import { Router } from 'express';
import { getAuth, requireDevice } from '../auth';
import type { Config } from '../config';
import type { ServerDb } from '../db/db';
import { buildStateSummary } from '../sync/shopState';

export function stateRouter(db: ServerDb, config: Config): Router {
  void config;
  const r = Router();
  r.get('/v1/state/summary', requireDevice(db), (_req, res) => {
    const { shopId } = getAuth(res);
    res.json(buildStateSummary(db, shopId));
  });
  return r;
}
