// Canonical order and concurrency (plan.md 6.1, 7.2).
import type { SeqOp } from '../model/ops';

/** Sort by (hlc, opId): the total order every replica computes identically. Returns a new array. */
export function sortCanonical<T extends { hlc: string; opId: string }>(ops: readonly T[]): T[] {
  return [...ops].sort((a, b) => (a.hlc < b.hlc ? -1 : a.hlc > b.hlc ? 1 : a.opId < b.opId ? -1 : a.opId > b.opId ? 1 : 0));
}

/** True when neither op could have seen the other (knownSeq test, plan.md 6.1). */
export function concurrent(a: SeqOp, b: SeqOp): boolean {
  void a;
  void b;
  throw new Error('NOT_IMPLEMENTED: concurrent (task A1)');
}
