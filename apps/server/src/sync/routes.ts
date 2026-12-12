// Sync routes (Track A). Thin wrappers over handlePush / handlePull.
import { Router } from 'express';
import { apiError } from '@khata/core';
import { getAuth, requireDevice } from '../auth';
import type { ServerDb } from '../db/db';
import { handlePull } from './pull';
import { handlePush } from './push';

function safe(fn: () => { status: number; json: unknown }): { status: number; json: unknown } {
  try {
    return fn();
  } catch (e) {
    const msg = String(e instanceof Error ? e.message : e);
    if (msg.startsWith('NOT_IMPLEMENTED')) return { status: 501, json: apiError('INTERNAL', msg) };
    throw e;
  }
}

export function syncRouter(db: ServerDb): Router {
  const r = Router();
  r.post('/v1/sync/push', requireDevice(db), (req, res) => {
    const out = safe(() => handlePush(db, getAuth(res), req.body));
    res.status(out.status).json(out.json);
  });
  r.get('/v1/sync/pull', requireDevice(db), (req, res) => {
    const q = req.query as { after?: string; limit?: string };
    const out = safe(() => handlePull(db, getAuth(res), { after: q.after, limit: q.limit }));
    res.status(out.status).json(out.json);
  });
  return r;
}
