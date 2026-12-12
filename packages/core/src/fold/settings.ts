// Shop settings: per-field LWW with field:settings:shop:<field>:<opId> conflicts (plan.md 7.2).
import type { SeqOp } from '../model/ops';
import { canonicalOps, compareStr, sortedById, writeFields, type FieldRegisters } from './canonical';
import { addConflict, conflictId, makeConflict, SETTINGS_ENTITY_ID, versionOf } from './conflicts';
import type { ConflictRecord } from './types';

export type SettingsResult = { settings: Map<string, { value: unknown; hlc: string }>; conflicts: ConflictRecord[] };

/** Fold settings.update ops (any order, duplicates allowed, other types ignored). Fields never set are absent. */
export function foldSettings(ops: readonly SeqOp[]): SettingsResult {
  const regs: FieldRegisters = new Map();
  const conflicts = new Map<string, ConflictRecord>();
  for (const op of canonicalOps(ops)) {
    if (op.type !== 'settings.update') continue;
    writeFields(regs, op, op.payload.set, (field, winner, loser) =>
      addConflict(
        conflicts,
        makeConflict(conflictId.field('settings', SETTINGS_ENTITY_ID, field, loser.opId), 'field', {}, winner.hlc, {
          entity: 'settings',
          entityId: SETTINGS_ENTITY_ID,
          field,
          winner: { ...versionOf(winner), value: winner.value },
          loser: { ...versionOf(loser), value: loser.value },
        }),
      ),
    );
  }
  const settings = new Map<string, { value: unknown; hlc: string }>();
  for (const [field, w] of regs) settings.set(field, { value: w.value, hlc: w.hlc });
  return { settings: sortedById(settings), conflicts: [...conflicts.values()].sort((a, b) => compareStr(a.id, b.id)) };
}
