// Shop admin CLI: `npm run shop -- create DEV "Dev Shop" <secret>` and `npm run shop -- list`.
import { join } from 'node:path';
import { z } from 'zod';
import { uuidv7 } from '@khata/core';
import { hashSecret } from '../src/auth';
import { loadConfig } from '../src/config';
import { openServerDb } from '../src/db/db';

const CreateArgs = z.object({
  code: z.string().regex(/^[A-Z0-9-]{3,20}$/, 'code must match ^[A-Z0-9-]{3,20}$'),
  name: z.string().trim().min(1, 'name required').max(60, 'name max 60 chars'),
  joinSecret: z.string().min(4, 'joinSecret min 4 chars').max(64, 'joinSecret max 64 chars'),
});

function printUsage(): void {
  console.error('Usage:');
  console.error('  npm run shop -- create <CODE> "<Name>" <joinSecret>');
  console.error('  npm run shop -- list');
}

function main(): void {
  const [cmd, ...args] = process.argv.slice(2);
  if (cmd !== 'create' && cmd !== 'list') {
    printUsage();
    process.exit(1);
  }

  const config = loadConfig();
  const db = openServerDb(join(config.dataDir, 'khata-server.db'));
  try {
    if (cmd === 'list') {
      const rows = db.all<{ id: string; code: string; name: string; allow_simulation: number; created_at: number }>(
        'SELECT id, code, name, allow_simulation, created_at FROM shops ORDER BY created_at, code',
      );
      if (rows.length === 0) {
        console.log('No shops found.');
        return;
      }
      for (const s of rows) {
        console.log(`${s.code}\t${s.name}\t${s.id}\tsim=${s.allow_simulation === 1 ? 'on' : 'off'}`);
      }
      return;
    }

    const parsed = CreateArgs.safeParse({ code: args[0], name: args[1], joinSecret: args[2] });
    if (!parsed.success) {
      console.error(z.prettifyError(parsed.error));
      printUsage();
      process.exitCode = 1;
      return;
    }
    const { code, name, joinSecret } = parsed.data;
    const existing = db.get<{ id: string }>('SELECT id FROM shops WHERE code = ?', [code]);
    if (existing) {
      console.error(`Shop ${code} already exists (${existing.id}).`);
      process.exitCode = 1;
      return;
    }
    const now = Date.now();
    const id = uuidv7(now);
    db.run('INSERT INTO shops (id, code, name, join_secret_hash, allow_simulation, created_at) VALUES (?, ?, ?, ?, 1, ?)', [
      id,
      code,
      name,
      hashSecret(joinSecret),
      now,
    ]);
    console.log(`Created shop ${code} (${id}): ${name}`);
  } finally {
    db.close();
  }
}

main();
