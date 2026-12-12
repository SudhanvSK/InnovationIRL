// Stub (Track B). Keep the factory signature; replace the handlers.
import { Router, type Response } from 'express';
import { apiError } from '@khata/core';
import type { ServerDb } from '../db/db';
import type { Config } from '../config';

function notYet(res: Response, task: string): void {
  res.status(501).json(apiError('INTERNAL', `Not implemented yet (${task})`));
}

export function simulateRouter(db: ServerDb, config: Config): Router {
  void db;
  void config;
  const r = Router();
  r.post('/v1/dev/simulate', (_req, res) => notYet(res, 'B7'));
  return r;
}
