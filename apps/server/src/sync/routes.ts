// Sync routes (Track A). Thin wrappers over handlePush / handlePull. Unexpected errors in pull reach the app's error
// middleware (500); handlePush answers 500 itself because it must keep the ops committed before the error.
import { Router } from 'express';
import { getAuth, requireDevice } from '../auth';
import type { ServerDb } from '../db/db';
import { handlePull } from './pull';
import { handlePush } from './push';

export function syncRouter(db: ServerDb): Router {
  const r = Router();
  r.post('/v1/sync/push', requireDevice(db), (req, res) => {
    const out = handlePush(db, getAuth(res), req.body);
    res.status(out.status).json(out.json);
  });
  r.get('/v1/sync/pull', requireDevice(db), (req, res) => {
    const out = handlePull(db, getAuth(res), { after: req.query.after, limit: req.query.limit });
    res.status(out.status).json(out.json);
  });
  return r;
}
