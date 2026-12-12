// GOLDEN: the server database wrapper over node:sqlite. Same SqlDb interface as the phone, so core code runs on both.
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { SqlDb, SqlParams } from '@khata/core';
import { migrateServer } from './schema';

export type ServerDb = SqlDb & { close(): void };

/** Opens (and creates) the server DB file, or ':memory:' for tests, and runs migrations. */
export function openServerDb(path: string): ServerDb {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const raw = new DatabaseSync(path);
  let depth = 0;
  const args = (params?: SqlParams) => params ?? [];

  const db: ServerDb = {
    run(sql, params) {
      const r = raw.prepare(sql).run(...args(params));
      return { changes: Number(r.changes) };
    },
    get<T>(sql: string, params?: SqlParams): T | undefined {
      return raw.prepare(sql).get(...args(params)) as T | undefined;
    },
    all<T>(sql: string, params?: SqlParams): T[] {
      return raw.prepare(sql).all(...args(params)) as T[];
    },
    exec(sql) {
      raw.exec(sql);
    },
    tx<T>(fn: () => T): T {
      if (depth > 0) return fn(); // nested: join the outer transaction
      raw.exec('BEGIN IMMEDIATE');
      depth++;
      try {
        const out = fn();
        raw.exec('COMMIT');
        return out;
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      } finally {
        depth--;
      }
    },
    close() {
      raw.close();
    },
  };
  migrateServer(db);
  return db;
}
