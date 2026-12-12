// Canonical order, concurrency and per-field LWW registers (plan.md 6.1, 7.2).
// Everything here is a pure function of the ops: no wall clock, no randomness.
import type { SeqOp } from '../model/ops';

type Ordered = { hlc: string; opId: string };

/** (hlc, opId) comparison: the total order every replica computes identically. Plain code-unit compare, never locale. */
export function compareCanonical(a: Ordered, b: Ordered): number {
  if (a.hlc < b.hlc) return -1;
  if (a.hlc > b.hlc) return 1;
  if (a.opId < b.opId) return -1;
  if (a.opId > b.opId) return 1;
  return 0;
}

/** Sort by (hlc, opId). Returns a new array. */
export function sortCanonical<T extends Ordered>(ops: readonly T[]): T[] {
  return [...ops].sort(compareCanonical);
}

/** Plain code-unit string compare (never localeCompare: it differs between phone and server). */
export function compareStr(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** What concurrency needs from an op. A SeqOp has all of it. */
export type CausalInfo = { deviceId: string; knownSeq: number; serverSeq: number | null };

/**
 * True when neither op could have seen the other (plan.md 6.1):
 * `X.serverSeq > Y.knownSeq && Y.serverSeq > X.knownSeq`, ops of the same device are never concurrent.
 * An op not yet acknowledged (serverSeq null) will get a seq above everything on the server today,
 * so it counts as +infinity: the answer is the same one every replica computes after the ack.
 */
export function concurrent(a: CausalInfo, b: CausalInfo): boolean {
  if (a.deviceId === b.deviceId) return false;
  const sa = a.serverSeq ?? Number.POSITIVE_INFINITY;
  const sb = b.serverSeq ?? Number.POSITIVE_INFINITY;
  return sa > b.knownSeq && sb > a.knownSeq;
}

function isRejected(op: SeqOp): boolean {
  return (op as { rejected?: unknown }).rejected === true;
}

/**
 * The fold's input step: dedupe by opId, drop rejected ops, sort by (hlc, opId).
 * Callers normally pass only accepted or pending ops; an op object carrying `rejected: true` is dropped too
 * (with every other copy of the same opId). Among copies of one opId the acknowledged one (lowest serverSeq) is kept,
 * so the result does not depend on input order or duplicates.
 */
export function canonicalOps(ops: readonly SeqOp[]): SeqOp[] {
  const rejected = new Set<string>();
  const byId = new Map<string, SeqOp>();
  for (const op of ops) {
    if (isRejected(op)) {
      rejected.add(op.opId);
      continue;
    }
    const prev = byId.get(op.opId);
    if (prev === undefined || preferCopy(op, prev)) byId.set(op.opId, op);
  }
  const out: SeqOp[] = [];
  for (const op of byId.values()) if (!rejected.has(op.opId)) out.push(op);
  return out.sort(compareCanonical);
}

function preferCopy(next: SeqOp, prev: SeqOp): boolean {
  if (next.serverSeq === null) return false;
  return prev.serverSeq === null || next.serverSeq < prev.serverSeq;
}

// ---------------------------------------------------------------------------------------------
// Per-field last-writer-wins registers, shared by customers, products and settings.

/** The op that last wrote a field, with the value it wrote. */
export type FieldWriter = CausalInfo & { opId: string; hlc: string; wallTime: number; value: unknown };

export type FieldRegisters = Map<string, FieldWriter>;

export function writerOf(op: SeqOp, value: unknown): FieldWriter {
  return { opId: op.opId, deviceId: op.deviceId, knownSeq: op.knownSeq, serverSeq: op.serverSeq, hlc: op.hlc, wallTime: op.wallTime, value };
}

/**
 * Apply one edit op to per-field registers in canonical order (plan.md 7.2, customer.update):
 * the later op wins; when the prior writer is concurrent and wrote a different value, `onLost` is called
 * with (field, winner, loser) so the caller records a field conflict.
 */
export function writeFields(
  regs: FieldRegisters,
  op: SeqOp,
  set: Readonly<Record<string, unknown>>,
  onLost: (field: string, winner: FieldWriter, loser: FieldWriter) => void,
): void {
  for (const field of Object.keys(set).sort(compareStr)) {
    const value = set[field];
    if (value === undefined) continue;
    const next = writerOf(op, value);
    const prior = regs.get(field);
    if (prior !== undefined && prior.value !== value && concurrent(prior, next)) onLost(field, next, prior);
    regs.set(field, next);
  }
}

/** Map with keys inserted in ascending id order (the fold's output collections are sorted by id). */
export function sortedById<V>(map: ReadonlyMap<string, V>): Map<string, V> {
  return new Map([...map.entries()].sort((a, b) => compareStr(a[0], b[0])));
}

/** Larger of two HLC strings. */
export function maxHlc(a: string, b: string): string {
  return a > b ? a : b;
}
