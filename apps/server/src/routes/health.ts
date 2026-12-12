// GOLDEN: the smallest route. A Router factory, a typed response, no auth.
import { Router } from 'express';
import type { HealthResponse } from '@khata/core';
import type { Config } from '../config';

export function healthRouter(config: Config): Router {
  const r = Router();
  r.get('/health', (_req, res) => {
    const body: HealthResponse = { ok: true, serverTime: Date.now(), version: config.version };
    res.json(body);
  });
  return r;
}
