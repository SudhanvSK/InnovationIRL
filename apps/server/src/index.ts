// Server entry: `npm run dev:server` (watch) or `npm run start -w @khata/server`.
import { join } from 'node:path';
import { createApp } from './app';
import { loadConfig } from './config';
import { openServerDb } from './db/db';

const config = loadConfig();
const db = openServerDb(join(config.dataDir, 'khata-server.db'));
const app = createApp({ db, config });

app.listen(config.port, () => {
  console.log(`KhataSetu server ${config.version} on http://localhost:${config.port} (data: ${config.dataDir})`);
});
