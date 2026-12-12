// Small helpers for scenario scripts (import from '../harness/helpers').
import type { ConflictKind, ConflictView, Result } from '@khata/core';
import type { SimDevice } from './types';

/** A scenario expectation that did not hold. The runner shows its message as the failure detail. */
export class ScenarioFailure extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ScenarioFailure';
  }
}

/** The value of a write, or a failure "<what> failed: <code> <message>". */
export function must<T>(r: Result<T>, what: string): T {
  if (!r.ok) throw new ScenarioFailure(`${what} failed: ${r.error.code} ${r.error.message}`);
  return r.value;
}

/** Open conflicts of one kind on a device. */
export function openConflicts(d: SimDevice, kind: ConflictKind): ConflictView[] {
  return d.q.conflicts('open').filter((c) => c.kind === kind);
}

/** First 8 characters of a checksum, for log lines. */
export const shortSum = (checksum: string): string => checksum.slice(0, 8);
