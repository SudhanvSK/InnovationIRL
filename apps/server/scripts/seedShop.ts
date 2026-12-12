// Idempotent DEMO shop seeder: `npx tsx apps/server/scripts/seedShop.ts --shop DEMO`
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { z } from 'zod';
import { sha256Hex, uuidv7, type Op } from '@khata/core';
import { loadConfig } from '../src/config';
import { openServerDb, type ServerDb } from '../src/db/db';
import { processOps } from '../src/sync/push';
import { buildStateSummary } from '../src/sync/shopState';

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_SEED_OPS_PATH = resolve(HERE, '..', '..', '..', 'packages', 'seed', 'out', 'seed-ops.json');
export const SEED_DEVICE_ID = 'dseed00001';
const CHUNK_SIZE = 200;

export type SeedShopResult = {
  shopId: string;
  shopCode: string;
  total: number;
  applied: number;
  duplicate: number;
  rejected: number;
  checksum: string;
  maxSeq: number;
};

function parseShopArg(argv: readonly string[]): string {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--shop' && argv[i + 1]) return argv[i + 1]!;
    if (arg.startsWith('--shop=')) return arg.slice('--shop='.length);
  }
  return 'DEMO';
}

function ensureSeedDevice(db: ServerDb, shopId: string): void {
  const existing = db.get<{ shop_id: string }>('SELECT shop_id FROM devices WHERE id = ?', [SEED_DEVICE_ID]);
  if (existing) {
    if (existing.shop_id !== shopId) {
      throw new Error(`Device ${SEED_DEVICE_ID} already belongs to shop ${existing.shop_id}`);
    }
    return;
  }
  const tokenHash = sha256Hex(randomBytes(32).toString('hex'));
  db.run('INSERT INTO devices (id, shop_id, name, token_hash, is_simulator, created_at) VALUES (?, ?, ?, ?, 1, ?)', [
    SEED_DEVICE_ID,
    shopId,
    'Seed Generator',
    tokenHash,
    Date.now(),
  ]);
}

export function seedShopOps(db: ServerDb, shopCode: string, opsPath: string = DEFAULT_SEED_OPS_PATH): SeedShopResult {
  const code = z.string().regex(/^[A-Z0-9-]{3,20}$/, 'Invalid shop code').parse(shopCode);
  const shop = db.get<{ id: string; code: string; name: string }>('SELECT id, code, name FROM shops WHERE code = ?', [code]);
  if (!shop) {
    throw new Error(`Shop ${code} not found. Create it first with: npm run shop -- create ${code} "Demo Shop" <secret>`);
  }

  ensureSeedDevice(db, shop.id);

  const raw = JSON.parse(readFileSync(opsPath, 'utf8')) as unknown;
  if (!Array.isArray(raw)) throw new Error(`Expected array in ${opsPath}`);
  const ops = raw as Op[];

  let applied = 0;
  let duplicate = 0;
  let rejected = 0;

  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batchId = uuidv7(Date.now());
    const results = processOps(db, shop.id, SEED_DEVICE_ID, chunk, batchId);
    for (const r of results) {
      if (r.status === 'applied') applied += 1;
      else if (r.status === 'duplicate') duplicate += 1;
      else rejected += 1;
    }
  }

  const summary = buildStateSummary(db, shop.id);
  return {
    shopId: shop.id,
    shopCode: shop.code,
    total: ops.length,
    applied,
    duplicate,
    rejected,
    checksum: summary.checksum.value,
    maxSeq: summary.maxSeq,
  };
}

function main(): void {
  const shopCode = parseShopArg(process.argv.slice(2));
  const config = loadConfig();
  const db = openServerDb(join(config.dataDir, 'khata-server.db'));
  try {
    const r = seedShopOps(db, shopCode);
    console.log(
      `seedShop: shop=${r.shopCode} total=${r.total} applied=${r.applied} duplicate=${r.duplicate} rejected=${r.rejected} maxSeq=${r.maxSeq} checksum=${r.checksum.slice(0, 16)}`,
    );
    if (r.rejected > 0) process.exitCode = 1;
  } finally {
    db.close();
  }
}

const isCli =
  typeof process !== 'undefined' &&
  typeof process.argv[1] === 'string' &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url;

if (isCli) {
  main();
}
