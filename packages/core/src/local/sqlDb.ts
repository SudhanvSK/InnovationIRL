// The one database interface core uses. Implemented over expo-sqlite (app: apps/mobile/src/db/open.ts)
// and node:sqlite (tests and tools: @khata/core/testing). Same SQL on both.
export type SqlParams = (string | number | null)[];

export interface SqlDb {
  run(sql: string, params?: SqlParams): { changes: number };
  get<T>(sql: string, params?: SqlParams): T | undefined;
  all<T>(sql: string, params?: SqlParams): T[];
  exec(sql: string): void;
  /** Runs fn inside BEGIN IMMEDIATE / COMMIT, ROLLBACK on throw. Nested calls join the outer transaction. */
  tx<T>(fn: () => T): T;
}

/** Read-only view (SELECT only), handed to @khata/reports and screens via @/data readDb. */
export type ReadDb = Pick<SqlDb, 'get' | 'all'>;
