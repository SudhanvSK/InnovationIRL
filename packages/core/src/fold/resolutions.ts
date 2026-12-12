// Conflict resolutions (plan.md 7.2): conflict.resolve ops in canonical order, the last one per conflictId wins.
import type { SeqOp } from '../model/ops';
import { canonicalOps, sortedById } from './canonical';
import type { ConflictRecord, ResolutionState } from './types';

/** Last conflict.resolve per conflictId (resolutions are kept even for conflicts not detected right now). */
export function foldResolutions(resolveOps: readonly SeqOp[]): Map<string, ResolutionState> {
  const out = new Map<string, ResolutionState>();
  for (const op of canonicalOps(resolveOps)) {
    if (op.type !== 'conflict.resolve') continue;
    out.set(op.payload.conflictId, {
      conflictId: op.payload.conflictId,
      opId: op.opId,
      action: op.payload.action,
      hlc: op.hlc,
      deviceId: op.deviceId,
      wallTime: op.wallTime,
    });
  }
  return sortedById(out);
}

export type ResolvedConflict = ConflictRecord & { status: 'open' | 'resolved'; resolution: ResolutionState | null };

/** Status of each conflict: resolved when any conflict.resolve op names it. */
export function applyResolutions(
  conflicts: readonly ConflictRecord[],
  resolveOps: readonly SeqOp[],
): { conflicts: ResolvedConflict[]; resolutions: Map<string, ResolutionState> } {
  const resolutions = foldResolutions(resolveOps);
  return {
    conflicts: conflicts.map((c) => {
      const r = resolutions.get(c.id) ?? null;
      return { ...c, status: r ? 'resolved' : 'open', resolution: r };
    }),
    resolutions,
  };
}
