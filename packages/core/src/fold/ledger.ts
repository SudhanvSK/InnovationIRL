// Customer ledger: entries, voids, corrections, balance, and the ledger conflict detectors
// (plan.md 7.2; scenarios 2, 4 and 5). Facts are never overwritten: a void or a correction only changes statuses.
import { dayKeyIST } from '../lib/time';
import type { SeqOp } from '../model/ops';
import { WALKIN_CUSTOMER_ID } from '../model/primitives';
import { canonicalOps, compareStr, concurrent } from './canonical';
import {
  addConflict,
  conflictId,
  makeConflict,
  unseenOf,
  versionOf,
  type EntryVersion,
  type PaymentVersion,
  type VersionInfo,
} from './conflicts';
import type { ConflictRecord, EntryLineState, EntryState } from './types';

export type LedgerResult = { entries: EntryState[]; balancePaise: number; conflicts: ConflictRecord[] };

const LEDGER_TYPES: ReadonlySet<string> = new Set(['sale.create', 'payment.create', 'balance.adjust', 'entry.void', 'entry.correct']);

export function isLedgerOp(op: SeqOp): boolean {
  return LEDGER_TYPES.has(op.type);
}

/** The customer a ledger op belongs to (null for other op types). */
export function ledgerCustomerId(op: SeqOp): string | null {
  switch (op.type) {
    case 'sale.create':
    case 'payment.create':
    case 'balance.adjust':
    case 'entry.void':
    case 'entry.correct':
      return op.payload.customerId;
    default:
      return null;
  }
}

function copyLines(lines: readonly EntryLineState[]): EntryLineState[] {
  return lines.map((l) => ({ productId: l.productId, name: l.name, unit: l.unit, qtyMilli: l.qtyMilli, unitPricePaise: l.unitPricePaise, lineTotalPaise: l.lineTotalPaise }));
}

function baseEntry(op: SeqOp, id: string, customerId: string): Omit<EntryState, 'kind' | 'amountPaise' | 'method' | 'note' | 'reason' | 'lines'> {
  return {
    id,
    customerId,
    status: 'active',
    replacesId: null,
    rootId: id,
    hlc: op.hlc,
    wallTime: op.wallTime,
    dayKey: dayKeyIST(op.wallTime),
    deviceId: op.deviceId,
    opId: op.opId,
  };
}

function entryVersion(e: EntryState | undefined): EntryVersion | null {
  if (!e) return null;
  return { opId: e.opId, deviceId: e.deviceId, hlc: e.hlc, wallTime: e.wallTime, entryId: e.id, amountPaise: e.amountPaise, reason: e.reason };
}

/**
 * Fold the ledger ops of ONE customer (sale.create, payment.create, balance.adjust, entry.void, entry.correct;
 * any order, duplicates allowed, other types ignored). Replays in canonical order:
 * - creates: a new active entry (an entry id already used is ignored);
 * - void(T): active -> voided; superseded -> voided and every correction below it -> conflict_voided
 *   (conflict void_vs_correct:<rootId>); already voided -> no-op;
 * - correct(T, R): T active -> T superseded, R active (root and day of T's root); T superseded -> R conflict_superseded
 *   (conflict competing_correction:<T>:<R>); T voided -> R conflict_voided (conflict void_vs_correct:<rootId>).
 * Then balance = sum of active entries, and the stale_adjustment and duplicate_payment detectors run.
 */
export function foldCustomerLedger(customerOps: readonly SeqOp[]): LedgerResult {
  const ops = canonicalOps(customerOps).filter(isLedgerOp);
  const entries = new Map<string, EntryState>();
  const children = new Map<string, string[]>();
  const firstCorrection = new Map<string, string>();
  const rootVoid = new Map<string, VersionInfo & { entryId: string; reason: string }>();
  const conflicts = new Map<string, ConflictRecord>();
  const adjustments: SeqOp[] = [];
  const payments: SeqOp[] = [];

  const put = (e: EntryState): boolean => {
    if (entries.has(e.id)) return false;
    entries.set(e.id, e);
    return true;
  };

  const descendants = (id: string): EntryState[] => {
    const out: EntryState[] = [];
    const queue = [...(children.get(id) ?? [])];
    for (let i = 0; i < queue.length; i++) {
      const e = entries.get(queue[i]!);
      if (!e) continue;
      out.push(e);
      queue.push(...(children.get(e.id) ?? []));
    }
    return out;
  };

  for (const op of ops) {
    switch (op.type) {
      case 'sale.create': {
        const p = op.payload;
        put({ ...baseEntry(op, p.entryId, p.customerId), kind: 'sale', amountPaise: p.totalPaise, method: null, note: p.note, reason: null, lines: copyLines(p.lines) });
        break;
      }
      case 'payment.create': {
        const p = op.payload;
        const fresh = put({ ...baseEntry(op, p.entryId, p.customerId), kind: 'payment', amountPaise: -p.amountPaise, method: p.method, note: p.note, reason: null, lines: [] });
        if (fresh) payments.push(op);
        break;
      }
      case 'balance.adjust': {
        const p = op.payload;
        const fresh = put({ ...baseEntry(op, p.entryId, p.customerId), kind: 'adjustment', amountPaise: p.deltaPaise, method: null, note: null, reason: p.reason, lines: [] });
        if (fresh) adjustments.push(op);
        break;
      }
      case 'entry.void': {
        const t = entries.get(op.payload.targetEntryId);
        if (!t) break;
        const info = { ...versionOf(op), entryId: t.id, reason: op.payload.reason };
        if (t.status === 'active') {
          t.status = 'voided';
          if (!rootVoid.has(t.rootId)) rootVoid.set(t.rootId, info);
        } else if (t.status === 'superseded') {
          t.status = 'voided';
          if (!rootVoid.has(t.rootId)) rootVoid.set(t.rootId, info);
          let live: EntryState | undefined;
          let last: EntryState | undefined;
          let changed = false;
          for (const d of descendants(t.id)) {
            if (d.status === 'active') live = d;
            if (d.status !== 'voided' && d.status !== 'conflict_voided') {
              d.status = 'conflict_voided';
              changed = true;
              last = d;
            }
          }
          if (changed) {
            const root = entries.get(t.rootId) ?? t;
            addConflict(
              conflicts,
              makeConflict(conflictId.voidVsCorrect(t.rootId), 'void_vs_correct', { customerId: t.customerId }, op.hlc, {
                rootId: t.rootId,
                entryKind: root.kind,
                voided: info,
                corrected: entryVersion(live ?? last),
              }),
            );
          }
        }
        // voided / conflict_voided / conflict_superseded: no-op (same intent, not a conflict)
        break;
      }
      case 'entry.correct': {
        const p = op.payload;
        const t = entries.get(p.targetEntryId);
        if (!t || entries.has(p.replacement.entryId)) break;
        const root = entries.get(t.rootId) ?? t;
        const rp = p.replacement;
        const r: EntryState = {
          ...baseEntry(op, rp.entryId, t.customerId),
          kind: rp.kind,
          amountPaise: rp.kind === 'sale' ? rp.totalPaise : -rp.amountPaise,
          method: rp.kind === 'payment' ? rp.method : null,
          note: rp.note,
          reason: p.reason,
          lines: rp.kind === 'sale' ? copyLines(rp.lines) : [],
          replacesId: t.id,
          rootId: t.rootId,
          dayKey: root.dayKey,
        };
        entries.set(r.id, r);
        children.set(t.id, [...(children.get(t.id) ?? []), r.id]);
        if (t.status === 'active') {
          t.status = 'superseded';
          r.status = 'active';
          firstCorrection.set(t.id, r.id);
        } else if (t.status === 'superseded' || t.status === 'conflict_superseded') {
          r.status = 'conflict_superseded';
          const keptId = firstCorrection.get(t.id);
          addConflict(
            conflicts,
            makeConflict(conflictId.competingCorrection(t.id, r.id), 'competing_correction', { customerId: t.customerId }, op.hlc, {
              targetEntryId: t.id,
              entryKind: t.kind,
              kept: entryVersion(keptId ? entries.get(keptId) : undefined),
              other: entryVersion(r)!,
            }),
          );
        } else {
          r.status = 'conflict_voided';
          addConflict(
            conflicts,
            makeConflict(conflictId.voidVsCorrect(t.rootId), 'void_vs_correct', { customerId: t.customerId }, op.hlc, {
              rootId: t.rootId,
              entryKind: root.kind,
              voided: rootVoid.get(t.rootId) ?? { ...versionOf(op), entryId: t.id, reason: '' },
              corrected: entryVersion(r),
            }),
          );
        }
        break;
      }
      default:
        break;
    }
  }

  let balancePaise = 0;
  for (const e of entries.values()) if (e.status === 'active') balancePaise += e.amountPaise;

  detectStaleAdjustments(ops, adjustments, entries, balancePaise, conflicts);
  detectDuplicatePayments(payments, entries, conflicts);

  return {
    entries: [...entries.values()].sort((a, b) => compareStr(a.id, b.id)),
    balancePaise,
    conflicts: [...conflicts.values()].sort((a, b) => compareStr(a.id, b.id)),
  };
}

/** stale_adjustment:<entryId>: an active, acknowledged adjustment and any ledger op of the customer concurrent with it. */
function detectStaleAdjustments(
  ops: readonly SeqOp[],
  adjustments: readonly SeqOp[],
  entries: ReadonlyMap<string, EntryState>,
  balanceNowPaise: number,
  conflicts: Map<string, ConflictRecord>,
): void {
  for (const a of adjustments) {
    if (a.type !== 'balance.adjust' || a.serverSeq === null) continue;
    const e = entries.get(a.payload.entryId);
    if (!e || e.opId !== a.opId || e.status !== 'active') continue;
    const unseen = ops.filter((x) => x.opId !== a.opId && concurrent(a, x));
    const first = unseen[0];
    if (!first) continue;
    const p = a.payload;
    addConflict(
      conflicts,
      makeConflict(conflictId.staleAdjustment(e.id), 'stale_adjustment', { customerId: e.customerId }, a.hlc > first.hlc ? a.hlc : first.hlc, {
        entryId: e.id,
        adjustment: { ...versionOf(a), expectedBalancePaise: p.expectedBalancePaise, targetBalancePaise: p.targetBalancePaise, deltaPaise: p.deltaPaise, reason: p.reason },
        balanceNowPaise,
        unseenCount: unseen.length,
        unseen: unseen.slice(0, 10).map(unseenOf),
      }),
    );
  }
}

/** duplicate_payment:<minId>:<maxId>: two active payments of the same customer and amount, concurrent. Walk-in is skipped. */
function detectDuplicatePayments(payments: readonly SeqOp[], entries: ReadonlyMap<string, EntryState>, conflicts: Map<string, ConflictRecord>): void {
  const byAmount = new Map<number, SeqOp[]>();
  for (const p of payments) {
    if (p.type !== 'payment.create' || p.payload.customerId === WALKIN_CUSTOMER_ID) continue;
    const e = entries.get(p.payload.entryId);
    if (!e || e.opId !== p.opId || e.status !== 'active') continue;
    const list = byAmount.get(p.payload.amountPaise);
    if (list) list.push(p);
    else byAmount.set(p.payload.amountPaise, [p]);
  }
  const pv = (op: SeqOp): PaymentVersion => ({
    ...versionOf(op),
    entryId: op.type === 'payment.create' ? op.payload.entryId : '',
    method: op.type === 'payment.create' ? op.payload.method : null,
  });
  for (const [amountPaise, list] of byAmount) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]!;
        const b = list[j]!; // later in canonical order
        if (!concurrent(a, b)) continue;
        const first = pv(a);
        const second = pv(b);
        const customerId = a.type === 'payment.create' ? a.payload.customerId : null;
        addConflict(
          conflicts,
          makeConflict(conflictId.duplicatePayment(first.entryId, second.entryId), 'duplicate_payment', { customerId }, b.hlc, { amountPaise, first, second }),
        );
      }
    }
  }
}
