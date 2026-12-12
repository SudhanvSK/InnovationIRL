// Stub (Track B). Keep the factory signature; replace the handlers.
import { Router, type Response } from 'express';
import { apiError } from '@khata/core';
import type { ServerDb } from '../db/db';
import type { Config } from '../config';

function notYet(res: Response, task: string): void {
  res.status(501).json(apiError('INTERNAL', `Not implemented yet (${task})`));
}

export function consoleRouter(db: ServerDb, config: Config): Router {
  void db;
  void config;
  const r = Router();
  r.post('/console/login', (_req, res) => notYet(res, 'B4'));
  r.get('/console/events', (_req, res) => notYet(res, 'B4'));
  r.get('/console/api/shops', (_req, res) => notYet(res, 'B4'));
  return r;
}
