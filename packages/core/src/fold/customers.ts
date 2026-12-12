// Customer profiles: first create wins, per-field LWW with field conflicts (plan.md 7.2, scenario 1).
import { normalizeName } from '../lib/text';
import type { SeqOp } from '../model/ops';
import { WALKIN_CUSTOMER_ID } from '../model/primitives';
import { canonicalOps, sortedById, writeFields, writerOf, type CausalInfo, type FieldRegisters, type FieldWriter } from './canonical';
import { addConflict, conflictId, makeConflict, versionOf, type VersionInfo } from './conflicts';
import type { ConflictRecord, CustomerState } from './types';

export const WALKIN_NAME = 'Walk-in / cash';
/** Device id and HLC of built-in records that have no op (the walk-in customer). */
export const SYSTEM_DEVICE_ID = 'd000000000';
export const ZERO_HLC = `0000000000000-0000-${SYSTEM_DEVICE_ID}`;

/** The built-in virtual customer every replica knows without a create op. */
export function walkinCustomer(): CustomerState {
  return {
    id: WALKIN_CUSTOMER_ID,
    name: WALKIN_NAME,
    phone: null,
    note: null,
    creditLimitPaise: null,
    archived: false,
    mergedIntoId: null,
    createdHlc: ZERO_HLC,
    createdAt: 0,
    createdByDevice: SYSTEM_DEVICE_ID,
    updatedHlc: ZERO_HLC,
  };
}

/** The winning customer.create op, for merges and duplicate detection. */
export type CustomerCreateInfo = CausalInfo & VersionInfo & { customerId: string; name: string; nameNorm: string; phone: string | null };

export type CustomerProfileResult = {
  /** Created customers sorted by id (walk-in not included), mergedIntoId always null here (merges.ts sets it). */
  customers: Map<string, CustomerState>;
  /** Winning create per customer, in canonical order. */
  creates: CustomerCreateInfo[];
  /** For customers that are archived now: the op that set archived = true (the field's last writer). */
  archivedBy: Map<string, FieldWriter>;
  conflicts: ConflictRecord[];
};

/**
 * Fold customer.create and customer.update ops (any order, duplicates allowed; other op types are ignored).
 * First create of an id wins; updates before the create in canonical order, or of unknown ids, are ignored.
 * Each field is a last-writer-wins register; a lost concurrent edit with a different value becomes
 * conflict `field:customer:<id>:<field>:<loserOpId>`.
 */
export function foldCustomerProfile(ops: readonly SeqOp[]): CustomerProfileResult {
  const customers = new Map<string, CustomerState>();
  const regs = new Map<string, FieldRegisters>();
  const conflicts = new Map<string, ConflictRecord>();
  const creates: CustomerCreateInfo[] = [];

  for (const op of canonicalOps(ops)) {
    if (op.type === 'customer.create') {
      const p = op.payload;
      if (customers.has(p.customerId) || p.customerId === WALKIN_CUSTOMER_ID) continue;
      customers.set(p.customerId, {
        id: p.customerId,
        name: p.name,
        phone: p.phone,
        note: p.note,
        creditLimitPaise: p.creditLimitPaise,
        archived: false,
        mergedIntoId: null,
        createdHlc: op.hlc,
        createdAt: op.wallTime,
        createdByDevice: op.deviceId,
        updatedHlc: op.hlc,
      });
      const r: FieldRegisters = new Map();
      r.set('name', writerOf(op, p.name));
      r.set('phone', writerOf(op, p.phone));
      r.set('note', writerOf(op, p.note));
      r.set('creditLimitPaise', writerOf(op, p.creditLimitPaise));
      r.set('archived', writerOf(op, false));
      regs.set(p.customerId, r);
      creates.push({
        ...versionOf(op),
        knownSeq: op.knownSeq,
        serverSeq: op.serverSeq,
        customerId: p.customerId,
        name: p.name,
        nameNorm: normalizeName(p.name),
        phone: p.phone,
      });
    } else if (op.type === 'customer.update') {
      const p = op.payload;
      const c = customers.get(p.customerId);
      const r = regs.get(p.customerId);
      if (!c || !r) continue;
      writeFields(r, op, p.set, (field, winner, loser) =>
        addConflict(
          conflicts,
          makeConflict(conflictId.field('customer', c.id, field, loser.opId), 'field', { customerId: c.id }, winner.hlc, {
            entity: 'customer',
            entityId: c.id,
            field,
            winner: { ...versionOf(winner), value: winner.value },
            loser: { ...versionOf(loser), value: loser.value },
          }),
        ),
      );
      const s = p.set;
      if (s.name !== undefined) c.name = s.name;
      if (s.phone !== undefined) c.phone = s.phone;
      if (s.note !== undefined) c.note = s.note;
      if (s.creditLimitPaise !== undefined) c.creditLimitPaise = s.creditLimitPaise;
      if (s.archived !== undefined) c.archived = s.archived;
      c.updatedHlc = op.hlc;
    }
  }

  const archivedBy = new Map<string, FieldWriter>();
  for (const c of customers.values()) {
    const w = regs.get(c.id)?.get('archived');
    if (c.archived && w) archivedBy.set(c.id, w);
  }
  return { customers: sortedById(customers), creates, archivedBy, conflicts: [...conflicts.values()] };
}
