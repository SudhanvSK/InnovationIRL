// Express app factory. Tests call createApp with an in-memory DB; src/index.ts calls it with the real one.
import express from 'express';
import { join } from 'node:path';
import { requireDevice } from './auth';
import type { Config } from './config';
import type { ServerDb } from './db/db';
import { errorHandler, notFound } from './middleware/errors';
import { requestId } from './middleware/requestId';
import { bodyLimitErrorHandler, pushRateLimit, securityHeaders } from './middleware/security';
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
  // Railway puts one proxy in front of the app: trust that one hop so req.ip is the phone's address (the right-most
  // X-Forwarded-For entry), not the proxy's. Per-IP limits then apply per phone; a client-sent X-Forwarded-For prefix is ignored.
  app.set('trust proxy', 1);
  app.use(requestId);
  app.use(securityHeaders);
  app.use(express.json({ limit: '2mb' }));
  app.use(bodyLimitErrorHandler);

  app.use(healthRouter(config));
  app.use(devicesRouter(db, config));
  app.post('/v1/sync/push', requireDevice(db), pushRateLimit());
  app.use(syncRouter(db));
  app.use(stateRouter(db, config));
  app.use(simulateRouter(db, config));
  app.use(consoleRouter(db, config));
  app.use(adminRouter(db, config));
  app.get('/console', (_req, res) => res.sendFile(join(__dirname, '..', 'public', 'console.html')));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
