// In-process server for the scenario runner (A6) and its tests: the real createApp on an in-memory DB, listening on
// 127.0.0.1 with a free port. Imported as '@khata/server/in-process' (package.json exports), only when no --url is given.
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../app';
import { loadConfig } from '../config';
import { openServerDb } from '../db/db';

export type InProcessServer = { baseUrl: string; close(): Promise<void> };

export async function startInProcessServer(opts: { adminKey: string }): Promise<InProcessServer> {
  const db = openServerDb(':memory:');
  const app = createApp({ db, config: loadConfig({ NODE_ENV: 'test', ADMIN_KEY: opts.adminKey }) });
  const server = await new Promise<Server>((resolve, reject) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
    s.on('error', reject);
  });
  const { port } = server.address() as AddressInfo;
  let closed = false;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    async close() {
      if (closed) return;
      closed = true;
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      db.close();
    },
  };
}
