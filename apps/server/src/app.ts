// Express app factory. Tests call createApp with an in-memory DB; src/index.ts calls it with the real one.
import express from 'express';
import { join } from 'node:path';
import { apiError } from '@khata/core';
import type { Config } from './config';
import type { ServerDb } from './db/db';
import { adminRouter } from './routes/admin';
import { consoleRouter } from './routes/console';
import { devicesRouter } from './routes/devices';
import { healthRouter } from './routes/health';
import { simulateRouter } from './routes/simulate';
import { stateRouter } from './routes/state';
import { syncRouter } from './sync/routes';

export type AppDeps = { db: ServerDb; config: Config };

export function createApp(deps: AppDeps): express.Express {
  const { db, config } = deps;
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  app.use(healthRouter(config));
  app.use(devicesRouter(db));
  app.use(syncRouter(db));
  app.use(stateRouter(db, config));
  app.use(simulateRouter(db, config));
  app.use(consoleRouter(db, config));
  app.use(adminRouter(db, config));
  app.get('/console', (_req, res) => res.sendFile(join(__dirname, '..', 'public', 'console.html')));

  app.use((_req, res) => {
    res.status(404).json(apiError('NOT_FOUND', 'Not found'));
  });
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    void _next;
    console.error('unhandled', String(err));
    res.status(500).json(apiError('INTERNAL', 'Internal error'));
  });
  return app;
}
