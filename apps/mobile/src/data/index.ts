// @/data: read hooks, useQuery and readDb (SELECT only, for @khata/reports).
import type { ReadDb, SqlParams } from '@khata/core';
import { getEngine } from './engine';

export * from './hooks';
export { useQuery } from './useQuery';

export const readDb: ReadDb = {
  get<T>(sql: string, params?: SqlParams): T | undefined {
    return getEngine().db.get<T>(sql, params);
  },
  all<T>(sql: string, params?: SqlParams): T[] {
    return getEngine().db.all<T>(sql, params);
  },
};
