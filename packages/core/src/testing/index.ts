// Node-only helpers for tests, scenarios and tools: `import { createTestDb } from '@khata/core/testing'`.
// Never import this from the app (it uses node:sqlite).
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import type { SqlDb, SqlParams } from '../local/sqlDb';
import { migrateDevice } from '../local/schema';

type SqlValue = string | number | null;

/**
 * SqlDb over node:sqlite. `tx` uses BEGIN IMMEDIATE / COMMIT / ROLLBACK; nested calls join the outer one.
 * Prepared statements are cached by SQL text (core's hot paths use constant SQL strings), like a phone adapter should.
 */
export function createNodeSqlDb(path = ':memory:'): SqlDb & { close(): void } {
  const db = new DatabaseSync(path);
  let depth = 0;
  const args = (params?: SqlParams): SqlValue[] => params ?? [];
  const cache = new Map<string, StatementSync>();
  const prepare = (sql: string): StatementSync => {
    let s = cache.get(sql);
    if (!s) {
      s = db.prepare(sql);
      cache.set(sql, s);
    }
    return s;
  };
  return {
    run(sql, params) {
      const r = prepare(sql).run(...args(params));
      return { changes: Number(r.changes) };
    },
    get<T>(sql: string, params?: SqlParams): T | undefined {
      return prepare(sql).get(...args(params)) as T | undefined;
    },
    all<T>(sql: string, params?: SqlParams): T[] {
      return prepare(sql).all(...args(params)) as T[];
    },
    exec(sql) {
      db.exec(sql);
    },
    tx<T>(fn: () => T): T {
      if (depth > 0) return fn();
      db.exec('BEGIN IMMEDIATE');
      depth++;
      try {
        const out = fn();
        db.exec('COMMIT');
        return out;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      } finally {
        depth--;
      }
    },
    close() {
      cache.clear();
      db.close();
    },
  };
}

/** In-memory device DB with the full schema. */
export function createTestDb(): SqlDb & { close(): void } {
  const db = createNodeSqlDb(':memory:');
  migrateDevice(db);
  return db;
}

/** mulberry32: deterministic numbers in [0, 1). */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic byte source: pass to setRandomSource for repeatable IDs. */
export function seededRandomBytes(seed: number): (n: number) => Uint8Array {
  const rnd = seededRandom(seed);
  return (n) => Uint8Array.from({ length: n }, () => Math.floor(rnd() * 256));
}

/** A clock that advances by stepMs on every call. */
export function fakeClock(startMs: number, stepMs = 1000): () => number {
  let t = startMs - stepMs;
  return () => {
    t += stepMs;
    return t;
  };
}
