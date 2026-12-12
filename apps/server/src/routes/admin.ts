// Stub (Track B). Keep the factory signature; replace the handlers.
import { Router, type Response } from 'express';
import { apiError } from '@khata/core';
import type { ServerDb } from '../db/db';
import type { Config } from '../config';

function notYet(res: Response, task: string): void {
  res.status(501).json(apiError('INTERNAL', `Not implemented yet (${task})`));
}

export function adminRouter(db: ServerDb, config: Config): Router {
  void db;
  void config;
  const r = Router();
  r.post('/admin/shops', (_req, res) => notYet(res, 'B2'));
  r.post('/admin/devices/:id/revoke', (_req, res) => notYet(res, 'B7'));
  r.post('/admin/scenarios/run', (_req, res) => notYet(res, 'B12'));
  return r;
}
