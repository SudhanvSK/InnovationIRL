// expo-sqlite adapter: implements core's SqlDb with the synchronous API (plan.md 3.1).
// Prepared statements are cached by SQL text (core SQL is constant strings plus a few filter variants), so a pull
// page of 500 ops does not prepare and finalize thousands of statements (A9 target: 5,000 ops in under 15 s).
import { deleteDatabaseSync, openDatabaseSync, type SQLiteDatabase, type SQLiteStatement } from 'expo-sqlite';
import type { SqlDb, SqlParams } from '@khata/core';

export type DeviceDb = SqlDb & {
  raw: SQLiteDatabase;
  /** SQLCipher version, or null when this build has no SQLCipher (Expo Go): then the file is not encrypted. */
  cipherVersion: string | null;
  /** Finalize cached statements and close the connection. The object must not be used afterwards. */
  close(): void;
};

/** Far above the number of distinct SQL texts core uses; only a safety net against unbounded growth. */
const MAX_CACHED_STATEMENTS = 300;

const HEX_KEY = /^[0-9a-f]{64}$/;

/**
 * Open (or create) the device database. keyHex = 32-byte raw SQLCipher key as 64 hex chars. Order matters:
 * PRAGMA key must be the first statement that touches the file. Without SQLCipher (Expo Go) PRAGMA key is a no-op.
 * Throws if the file cannot be read with this key (e.g. the key was lost): the caller shows "Reset this device".
 */
export function openDeviceDb(name: string, keyHex: string | null): DeviceDb {
  const raw = openDatabaseSync(name);
  let cipherVersion: string | null = null;
  try {
    // Answers without reading the file: a row only when the build has SQLCipher (expo-sqlite docs).
    cipherVersion = raw.getFirstSync<{ cipher_version: string }>('PRAGMA cipher_version', [])?.cipher_version ?? null;
    if (cipherVersion !== null && keyHex !== null) {
      if (!HEX_KEY.test(keyHex)) throw new Error('Database key has the wrong format');
      raw.execSync(`PRAGMA key = "x'${keyHex}'"`);
    }
    // First real read: fails with "file is not a database" when the key does not match the file.
    raw.getFirstSync('SELECT COUNT(*) AS n FROM sqlite_master', []);
    // WAL: commits append to the log instead of rewriting pages; synchronous stays FULL (durable ledger writes).
    raw.execSync('PRAGMA journal_mode = WAL');
  } catch (e) {
    try {
      raw.closeSync();
    } catch {
      // already unusable
    }
    throw e;
  }
  return wrap(raw, cipherVersion);
}

/** Delete the database file and its -wal/-shm/-journal files. The database must be closed first. */
export function deleteDeviceDb(name: string): void {
  deleteDatabaseSync(name);
}

function wrap(raw: SQLiteDatabase, cipherVersion: string | null): DeviceDb {
  const cache = new Map<string, SQLiteStatement>();
  let depth = 0;
  let closed = false;
  const p = (params?: SqlParams) => params ?? [];

  function stmt(sql: string): SQLiteStatement {
    const hit = cache.get(sql);
    if (hit) return hit;
    if (cache.size >= MAX_CACHED_STATEMENTS) {
      // Evict the oldest entry. Every result is read completely (or reset) before the next call, so no cursor is live.
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) {
        cache.get(oldest)?.finalizeSync();
        cache.delete(oldest);
      }
    }
    const s = raw.prepareSync(sql);
    cache.set(sql, s);
    return s;
  }

  return {
    raw,
    cipherVersion,
    run(sql, params) {
      // The native run resets the statement and clears old bindings before binding these params.
      return { changes: stmt(sql).executeSync(p(params)).changes };
    },
    get<T>(sql: string, params?: SqlParams): T | undefined {
      const res = stmt(sql).executeSync<T>(p(params));
      const row = res.getFirstSync();
      // Release the cursor at once, so no read stays open between calls (the statement is reused later).
      res.resetSync();
      return row ?? undefined;
    },
    all<T>(sql: string, params?: SqlParams): T[] {
      return stmt(sql).executeSync<T>(p(params)).getAllSync();
    },
    exec(sql) {
      raw.execSync(sql);
    },
    tx<T>(fn: () => T): T {
      // Nested tx joins the outer one (core decision D32: commands never run inside an app transaction).
      if (depth > 0) return fn();
      raw.execSync('BEGIN IMMEDIATE');
      depth++;
      try {
        const out = fn();
        raw.execSync('COMMIT');
        return out;
      } catch (e) {
        raw.execSync('ROLLBACK');
        throw e;
      } finally {
        depth--;
      }
    },
    close() {
      if (closed) return;
      closed = true;
      for (const s of cache.values()) {
        try {
          s.finalizeSync();
        } catch {
          // closing finalizes leftovers anyway
        }
      }
      cache.clear();
      raw.closeSync();
    },
  };
}

/** App-only meta values (not part of core's MetaKey list), e.g. the judge's persisted Force offline switch. */
export function readAppMeta(db: SqlDb, key: string): string | null {
  return db.get<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key])?.value ?? null;
}

export function writeAppMeta(db: SqlDb, key: string, value: string): void {
  db.run('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
}
