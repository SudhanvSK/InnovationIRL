// Server schema (plan.md 5.2). Owned by Track A, frozen.
import { randomHex, type SqlDb } from '@khata/core';

export const SERVER_SCHEMA_VERSION = 1;

const DDL_V1 = `
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE shops (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  join_secret_hash TEXT NOT NULL, allow_simulation INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL);
CREATE TABLE devices (id TEXT PRIMARY KEY, shop_id TEXT NOT NULL REFERENCES shops(id), name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE, is_simulator INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, last_seen_at INTEGER, revoked_at INTEGER);
CREATE TABLE ops (
  server_seq INTEGER PRIMARY KEY AUTOINCREMENT, shop_id TEXT NOT NULL, op_id TEXT NOT NULL,
  device_id TEXT NOT NULL, hlc TEXT NOT NULL, wall_time INTEGER NOT NULL, known_seq INTEGER NOT NULL,
  type TEXT NOT NULL, payload TEXT NOT NULL, v INTEGER NOT NULL, batch_id TEXT NOT NULL, received_at INTEGER NOT NULL,
  UNIQUE (shop_id, op_id));
CREATE INDEX ops_shop_seq ON ops(shop_id, server_seq);
CREATE TABLE op_receipts (
  shop_id TEXT NOT NULL, op_id TEXT NOT NULL, device_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('applied','rejected')), server_seq INTEGER,
  error_code TEXT, error_message TEXT, first_batch_id TEXT NOT NULL,
  first_seen_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL, seen_count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (shop_id, op_id));
CREATE TABLE batches (shop_id TEXT NOT NULL, batch_id TEXT NOT NULL, device_id TEXT NOT NULL,
  request_hash TEXT NOT NULL, response_json TEXT NOT NULL, op_count INTEGER NOT NULL,
  received_at INTEGER NOT NULL, replay_count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (shop_id, batch_id));
CREATE TABLE sync_events (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id TEXT NOT NULL, device_id TEXT,
  at INTEGER NOT NULL, kind TEXT NOT NULL, batch_id TEXT, op_id TEXT, detail TEXT);
CREATE INDEX sync_events_shop ON sync_events(shop_id, id);
`;

/** Creates or upgrades the server schema; sets a random server_epoch when the DB is created. */
export function migrateServer(db: SqlDb): void {
  db.exec('PRAGMA journal_mode = WAL;');
  // Per connection: wait up to 5 s for another process's write (seed script, shop CLI) instead of failing at once
  // with "database is locked" (node:sqlite's default busy timeout is 0).
  db.exec('PRAGMA busy_timeout = 5000;');
  const version = db.get<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
  if (version >= SERVER_SCHEMA_VERSION) return;
  db.tx(() => {
    if (version < 1) {
      db.exec(DDL_V1);
      db.run('INSERT INTO meta (key, value) VALUES (?, ?)', ['server_epoch', randomHex(8)]);
      db.run('INSERT INTO meta (key, value) VALUES (?, ?)', ['schema_version', String(SERVER_SCHEMA_VERSION)]);
    }
    db.exec(`PRAGMA user_version = ${SERVER_SCHEMA_VERSION}`);
  });
}

export function getServerEpoch(db: SqlDb): string {
  return db.get<{ value: string }>("SELECT value FROM meta WHERE key = 'server_epoch'")?.value ?? '';
}
