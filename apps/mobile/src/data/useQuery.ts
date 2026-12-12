// useQuery(fn, deps): re-runs fn after every write or sync (data version bump) or when deps change.
// deps must be JSON-serializable values (ids, search text, flags).
import { useMemo } from 'react';
import { useDataStore } from '@/state/dataStore';

export function useQuery<T>(fn: () => T, deps: unknown[]): T {
  const version = useDataStore((s) => s.version);
  const key = JSON.stringify(deps);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => fn(), [version, key]);
}
