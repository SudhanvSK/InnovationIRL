// expo-sqlite adapter: implements core's SqlDb with the synchronous API (plan.md 3.1).
import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
import type { SqlDb, SqlParams } from '@khata/core';

export type DeviceDb = SqlDb & { raw: SQLiteDatabase };

export function openDeviceDb(name: string): DeviceDb {
  const raw = openDatabaseSync(name);
  let depth = 0;
  const p = (params?: SqlParams) => params ?? [];
  return {
    raw,
    run(sql, params) {
      const r = raw.runSync(sql, p(params));
      return { changes: r.changes };
    },
    get<T>(sql: string, params?: SqlParams): T | undefined {
      return raw.getFirstSync<T>(sql, p(params)) ?? undefined;
    },
    all<T>(sql: string, params?: SqlParams): T[] {
      return raw.getAllSync<T>(sql, p(params));
    },
    exec(sql) {
      raw.execSync(sql);
    },
    tx<T>(fn: () => T): T {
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
  };
}
