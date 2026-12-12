// Device schema (plan.md 5.1). Frozen after Phase 0: only Track A changes it, with a new version number.
import type { SqlDb } from './sqlDb';

export const DEVICE_SCHEMA_VERSION = 1;

export const DEVICE_DDL_V1 = `
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE devices (id TEXT PRIMARY KEY, name TEXT NOT NULL, is_simulator INTEGER NOT NULL DEFAULT 0);
CREATE TABLE ops (
  op_id        TEXT PRIMARY KEY,
  local_seq    INTEGER NOT NULL UNIQUE,
  hlc          TEXT NOT NULL,
  device_id    TEXT NOT NULL,
  wall_time    INTEGER NOT NULL,
  known_seq    INTEGER NOT NULL,
  type         TEXT NOT NULL,
  customer_id  TEXT,
  product_id   TEXT,
  payload      TEXT NOT NULL,
  v            INTEGER NOT NULL DEFAULT 1,
  origin       TEXT NOT NULL CHECK (origin IN ('local','remote')),
  sync_status  TEXT NOT NULL CHECK (sync_status IN ('pending','acked','rejected')),
  server_seq   INTEGER,
  reject_code  TEXT,
  reject_message TEXT,
  inserted_at  INTEGER NOT NULL
);
CREATE INDEX ops_pending  ON ops(sync_status, local_seq);
CREATE INDEX ops_customer ON ops(customer_id, hlc);
CREATE INDEX ops_product  ON ops(product_id, hlc);
CREATE INDEX ops_type     ON ops(type);
CREATE TABLE customers (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, name_norm TEXT NOT NULL, phone TEXT, note TEXT,
  credit_limit_paise INTEGER, archived INTEGER NOT NULL DEFAULT 0, merged_into_id TEXT,
  balance_paise INTEGER NOT NULL DEFAULT 0,
  total_credit_paise INTEGER NOT NULL DEFAULT 0, total_paid_paise INTEGER NOT NULL DEFAULT 0,
  last_activity_at INTEGER, created_at INTEGER NOT NULL, created_hlc TEXT NOT NULL,
  created_by_device TEXT NOT NULL, updated_hlc TEXT NOT NULL
);
CREATE INDEX customers_name ON customers(name_norm);
CREATE TABLE products (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, name_norm TEXT NOT NULL, unit TEXT NOT NULL,
  price_paise INTEGER NOT NULL, low_stock_milli INTEGER NOT NULL, category TEXT,
  archived INTEGER NOT NULL DEFAULT 0, stock_milli INTEGER NOT NULL DEFAULT 0,
  sold_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, created_hlc TEXT NOT NULL, updated_hlc TEXT NOT NULL
);
CREATE INDEX products_name ON products(name_norm);
CREATE TABLE entries (
  id TEXT PRIMARY KEY, customer_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('sale','payment','adjustment')),
  amount_paise INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active','voided','superseded','conflict_voided','conflict_superseded')),
  replaces_id TEXT, root_id TEXT NOT NULL, method TEXT, note TEXT, reason TEXT,
  hlc TEXT NOT NULL, wall_time INTEGER NOT NULL, day_key TEXT NOT NULL,
  device_id TEXT NOT NULL, op_id TEXT NOT NULL, item_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX entries_customer ON entries(customer_id, hlc);
CREATE INDEX entries_day ON entries(day_key, status);
CREATE TABLE entry_lines (
  entry_id TEXT NOT NULL, line_no INTEGER NOT NULL, product_id TEXT NOT NULL, name TEXT NOT NULL,
  unit TEXT NOT NULL, qty_milli INTEGER NOT NULL, unit_price_paise INTEGER NOT NULL, line_total_paise INTEGER NOT NULL,
  PRIMARY KEY (entry_id, line_no)
);
CREATE INDEX entry_lines_product ON entry_lines(product_id);
CREATE TABLE stock_moves (
  id TEXT PRIMARY KEY, product_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('opening','restock','count','damage','return','other')),
  delta_milli INTEGER NOT NULL, expected_milli INTEGER, note TEXT,
  hlc TEXT NOT NULL, wall_time INTEGER NOT NULL, day_key TEXT NOT NULL, device_id TEXT NOT NULL, op_id TEXT NOT NULL
);
CREATE INDEX stock_moves_product ON stock_moves(product_id, hlc);
CREATE TABLE conflicts (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, customer_id TEXT, product_id TEXT,
  detected_hlc TEXT NOT NULL, detected_at INTEGER NOT NULL, detail TEXT NOT NULL
);
CREATE TABLE resolutions (conflict_id TEXT PRIMARY KEY, op_id TEXT NOT NULL, action TEXT NOT NULL, hlc TEXT NOT NULL, device_id TEXT NOT NULL, wall_time INTEGER NOT NULL);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, hlc TEXT NOT NULL);
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hlc TEXT NOT NULL,
  at INTEGER NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('sale','payment','adjustment','stock','customer','product','conflict','sync','security','settings','system')),
  action TEXT NOT NULL,
  origin TEXT NOT NULL CHECK (origin IN ('local','remote','system')),
  op_id TEXT, device_id TEXT, customer_id TEXT, product_id TEXT, entry_id TEXT,
  summary TEXT NOT NULL,
  before_json TEXT, after_json TEXT
);
CREATE INDEX audit_hlc ON audit_log(hlc DESC);
CREATE INDEX audit_customer ON audit_log(customer_id, hlc DESC);
CREATE INDEX audit_product ON audit_log(product_id, hlc DESC);
CREATE UNIQUE INDEX audit_op ON audit_log(op_id) WHERE op_id IS NOT NULL;
`;

/** Projection tables: truncated and refolded by rebuild(). */
export const PROJECTION_TABLES = ['customers', 'products', 'entries', 'entry_lines', 'stock_moves', 'conflicts', 'resolutions', 'settings'] as const;

/** Creates or upgrades the device schema using PRAGMA user_version. Safe to call on every start. */
export function migrateDevice(db: SqlDb): void {
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = OFF;');
  const row = db.get<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;
  if (version >= DEVICE_SCHEMA_VERSION) return;
  db.tx(() => {
    if (version < 1) {
      db.exec(DEVICE_DDL_V1);
      db.run('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', ['schema_version', String(DEVICE_SCHEMA_VERSION)]);
    }
    db.exec(`PRAGMA user_version = ${DEVICE_SCHEMA_VERSION}`);
  });
}
