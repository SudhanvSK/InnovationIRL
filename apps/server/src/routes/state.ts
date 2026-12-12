// Stub (Track B). Keep the factory signature; replace the handlers.
import { Router, type Response } from 'express';
import { apiError } from '@khata/core';
import type { ServerDb } from '../db/db';
import type { Config } from '../config';

function notYet(res: Response, task: string): void {
  res.status(501).json(apiError('INTERNAL', `Not implemented yet (${task})`));
}

export function stateRouter(db: ServerDb, config: Config): Router {
  void db;
  void config;
  const r = Router();
  r.get('/v1/state/summary', (_req, res) => notYet(res, 'B5'));
  return r;
}
