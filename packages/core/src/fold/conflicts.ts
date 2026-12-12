// Conflict records: ids (plan.md 7.2), detail shapes, and the plain-English view for screens (ConflictView, plan.md 8.4).
import { parseHlc } from '../lib/hlc';
import { formatPaise } from '../lib/money';
import { formatQty } from '../lib/qty';
import type { OpType, SeqOp } from '../model/ops';
import type { PayMethod, Unit } from '../model/primitives';
import type { ConflictAction, ConflictKind, ConflictView, EntryKind } from '../model/views';
import type { ConflictRecord, ResolutionState } from './types';

// ---------------------------------------------------------------------------------------------
// Ids, exactly as plan.md 7.2.

export type FieldEntity = 'customer' | 'product' | 'settings';

export const conflictId = {
  field: (entity: FieldEntity, entityId: string, field: string, loserOpId: string) => `field:${entity}:${entityId}:${field}:${loserOpId}`,
  staleAdjustment: (entryId: string) => `stale_adjustment:${entryId}`,
  voidVsCorrect: (rootId: string) => `void_vs_correct:${rootId}`,
  competingCorrection: (targetEntryId: string, replacementEntryId: string) => `competing_correction:${targetEntryId}:${replacementEntryId}`,
  duplicatePayment: (a: string, b: string) => `duplicate_payment:${a < b ? a : b}:${a < b ? b : a}`,
  duplicateCustomer: (a: string, b: string) => `duplicate_customer:${a < b ? a : b}:${a < b ? b : a}`,
  oversell: (productId: string, entryId: string) => `oversell:${productId}:${entryId}`,
  archivedWithBalance: (customerId: string, opId: string) => `archived_with_balance:${customerId}:${opId}`,
} as const;

/** Settings have one entity: the shop. */
export const SETTINGS_ENTITY_ID = 'shop';

// ---------------------------------------------------------------------------------------------
// Detail shapes (stored as JSON in the device conflicts table; ids only, names are looked up at view time).

export type VersionInfo = { opId: string; deviceId: string; hlc: string; wallTime: number };

export function versionOf(op: { opId: string; deviceId: string; hlc: string; wallTime: number }): VersionInfo {
  return { opId: op.opId, deviceId: op.deviceId, hlc: op.hlc, wallTime: op.wallTime };
}

export type FieldConflictDetail = {
  entity: FieldEntity;
  entityId: string;
  field: string;
  winner: VersionInfo & { value: unknown };
  loser: VersionInfo & { value: unknown };
};

export type UnseenOp = VersionInfo & { type: OpType; entryId: string | null; amountPaise: number | null };
export type StaleAdjustmentDetail = {
  entryId: string;
  adjustment: VersionInfo & { expectedBalancePaise: number; targetBalancePaise: number; deltaPaise: number; reason: string };
  /** The customer's own balance now (what "Keep" keeps). */
  balanceNowPaise: number;
  unseenCount: number;
  /** First 10 concurrent ledger ops in canonical order. */
  unseen: UnseenOp[];
};

export type EntryVersion = VersionInfo & { entryId: string; amountPaise: number; reason: string | null };
export type VoidVsCorrectDetail = {
  rootId: string;
  entryKind: EntryKind;
  /** The void op and the entry it targeted. */
  voided: VersionInfo & { entryId: string; reason: string };
  /** The correction that lost to the void ("Restore corrected" copies this entry). */
  corrected: EntryVersion | null;
};

export type CompetingCorrectionDetail = {
  targetEntryId: string;
  entryKind: EntryKind;
  /** The first correction in canonical order (kept). */
  kept: EntryVersion | null;
  /** The correction that lost ("Use other correction" copies this entry). */
  other: EntryVersion;
};

export type PaymentVersion = VersionInfo & { entryId: string; method: PayMethod | null };
export type DuplicatePaymentDetail = {
  amountPaise: number;
  first: PaymentVersion;
  /** Later in canonical order: "Void the second one" voids this entry. */
  second: PaymentVersion;
};

export type CustomerVersion = VersionInfo & { customerId: string; name: string; phone: string | null };
export type DuplicateCustomerDetail = {
  matchedOn: 'phone' | 'name' | 'phone_and_name';
  /** Sorted by customerId. */
  customers: [CustomerVersion, CustomerVersion];
};

export type OversellDetail = {
  productId: string;
  entryId: string;
  unit: Unit | null;
  sale: VersionInfo;
  qtyMilli: number;
  stockBeforeMilli: number;
  stockAfterMilli: number;
  stockNowMilli: number;
};

export type ArchivedWithBalanceDetail = {
  customerId: string;
  archivedBy: VersionInfo;
  /** Group balance (the merge representative's balance). */
  balancePaise: number;
};

export type ConflictDetail =
  | FieldConflictDetail
  | StaleAdjustmentDetail
  | VoidVsCorrectDetail
  | CompetingCorrectionDetail
  | DuplicatePaymentDetail
  | DuplicateCustomerDetail
  | OversellDetail
  | ArchivedWithBalanceDetail;

export function makeConflict(
  id: string,
  kind: ConflictKind,
  ids: { customerId?: string | null; productId?: string | null },
  detectedHlc: string,
  detail: ConflictDetail,
): ConflictRecord {
  return { id, kind, customerId: ids.customerId ?? null, productId: ids.productId ?? null, detectedHlc, detail };
}

/** Insert into a conflicts map keeping the first record for an id (deterministic: callers run in canonical order). */
export function addConflict(map: Map<string, ConflictRecord>, rec: ConflictRecord): void {
  if (!map.has(rec.id)) map.set(rec.id, rec);
}

/** Ledger op summary used by stale_adjustment details. */
export function unseenOf(op: SeqOp): UnseenOp {
  const v = versionOf(op);
  switch (op.type) {
    case 'sale.create':
      return { ...v, type: op.type, entryId: op.payload.entryId, amountPaise: op.payload.totalPaise };
    case 'payment.create':
      return { ...v, type: op.type, entryId: op.payload.entryId, amountPaise: op.payload.amountPaise };
    case 'balance.adjust':
      return { ...v, type: op.type, entryId: op.payload.entryId, amountPaise: op.payload.deltaPaise };
    case 'entry.void':
      return { ...v, type: op.type, entryId: op.payload.targetEntryId, amountPaise: null };
    case 'entry.correct': {
      const r = op.payload.replacement;
      return { ...v, type: op.type, entryId: r.entryId, amountPaise: r.kind === 'sale' ? r.totalPaise : r.amountPaise };
    }
    default:
      return { ...v, type: op.type, entryId: null, amountPaise: null };
  }
}

// ---------------------------------------------------------------------------------------------
// View (plain English; UI text: no em dashes).

export type ConflictNames = {
  device: (deviceId: string) => string;
  customer: (customerId: string) => string;
  product: (productId: string) => string;
};

const FIELD_LABELS: Record<string, string> = {
  name: 'Name',
  phone: 'Phone',
  note: 'Note',
  creditLimitPaise: 'Credit limit',
  archived: 'Archived',
  unit: 'Unit',
  pricePaise: 'Price',
  lowStockMilli: 'Low stock level',
  category: 'Category',
  shopName: 'Shop name',
  ownerPhone: 'Owner phone',
  upiId: 'UPI ID',
  lowStockDefaultMilli: 'Default low stock level',
  reminderFooter: 'Reminder footer',
};

export function fieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field;
}

export function formatFieldValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return 'None';
  if (typeof value === 'boolean') return field === 'archived' ? (value ? 'Archived' : 'Active') : value ? 'Yes' : 'No';
  if (typeof value === 'number') {
    if (field.endsWith('Paise')) return formatPaise(value);
    if (field.endsWith('Milli')) return String(value / 1000);
    return String(value);
  }
  return String(value);
}

const OP_LABELS: Partial<Record<OpType, string>> = {
  'sale.create': 'sale',
  'payment.create': 'payment',
  'balance.adjust': 'balance change',
  'entry.void': 'void',
  'entry.correct': 'correction',
};

function atOf(hlc: string): number {
  try {
    return parseHlc(hlc).pt;
  } catch {
    return 0;
  }
}

type Act = ConflictView['actions'][number];
const act = (action: ConflictAction, label: string, tone: Act['tone']): Act => ({ action, label, tone });

type Parts = Pick<ConflictView, 'title' | 'description' | 'versions' | 'actions'>;

function fieldParts(d: FieldConflictDetail, names: ConflictNames): Parts {
  const label = fieldLabel(d.field);
  const win = formatFieldValue(d.field, d.winner.value);
  const lose = formatFieldValue(d.field, d.loser.value);
  const winDev = names.device(d.winner.deviceId);
  const loseDev = names.device(d.loser.deviceId);
  const subject =
    d.entity === 'customer' ? `${names.customer(d.entityId)}: ` : d.entity === 'product' ? `${names.product(d.entityId)}: ` : 'Shop settings: ';
  return {
    title: `${label} changed on 2 counters`,
    description: `${subject}${winDev} set ${win}, ${loseDev} set ${lose} at the same time. ${winDev}'s change is kept.`,
    versions: [
      { label: 'Kept', deviceName: winDev, at: d.winner.wallTime, fields: [{ label, value: win }] },
      { label: 'Other value', deviceName: loseDev, at: d.loser.wallTime, fields: [{ label, value: lose }] },
    ],
    actions: [act('accept', 'Keep', 'primary'), act('apply_alternative', 'Use other value', 'neutral')],
  };
}

function staleParts(d: StaleAdjustmentDetail, names: ConflictNames, customerName: string): Parts {
  const adjDev = names.device(d.adjustment.deviceId);
  const first = d.unseen[0];
  const firstText = first
    ? `${names.device(first.deviceId)}'s ${OP_LABELS[first.type] ?? 'entry'}${first.amountPaise !== null ? ` of ${formatPaise(Math.abs(first.amountPaise))}` : ''}`
    : 'another counter';
  const more = d.unseenCount > 1 ? ` and ${d.unseenCount - 1} more` : '';
  return {
    title: 'Balance set without seeing other entries',
    description: `${adjDev} set ${customerName}'s balance to ${formatPaise(d.adjustment.targetBalancePaise)} without seeing ${firstText}${more}. Balance now: ${formatPaise(d.balanceNowPaise)}.`,
    versions: [
      {
        label: 'Balance set',
        deviceName: adjDev,
        at: d.adjustment.wallTime,
        fields: [
          { label: 'Balance seen', value: formatPaise(d.adjustment.expectedBalancePaise) },
          { label: 'Set to', value: formatPaise(d.adjustment.targetBalancePaise) },
        ],
      },
      ...d.unseen.slice(0, 3).map((u) => ({
        label: 'Not seen',
        deviceName: names.device(u.deviceId),
        at: u.wallTime,
        fields: [{ label: OP_LABELS[u.type] ?? 'entry', value: u.amountPaise !== null ? formatPaise(Math.abs(u.amountPaise)) : 'None' }],
      })),
    ],
    actions: [
      act('accept', `Keep ${formatPaise(d.balanceNowPaise)}`, 'primary'),
      act('apply_alternative', `Make it ${formatPaise(d.adjustment.targetBalancePaise)}`, 'neutral'),
    ],
  };
}

function entryFields(e: EntryVersion | null): { label: string; value: string }[] {
  if (!e) return [];
  const fields = [{ label: 'Amount', value: formatPaise(Math.abs(e.amountPaise)) }];
  if (e.reason) fields.push({ label: 'Reason', value: e.reason });
  return fields;
}

function voidParts(d: VoidVsCorrectDetail, names: ConflictNames): Parts {
  const kind = d.entryKind;
  const voidDev = names.device(d.voided.deviceId);
  const corrDev = d.corrected ? names.device(d.corrected.deviceId) : 'another counter';
  return {
    title: `${cap(kind)} corrected and voided`,
    description: `Corrected on ${corrDev}, voided on ${voidDev}. The void wins: the balance excludes both versions.`,
    versions: [
      { label: 'Voided', deviceName: voidDev, at: d.voided.wallTime, fields: [{ label: 'Reason', value: d.voided.reason }] },
      ...(d.corrected ? [{ label: 'Corrected', deviceName: corrDev, at: d.corrected.wallTime, fields: entryFields(d.corrected) }] : []),
    ],
    actions: [act('accept', 'Keep void', 'primary'), act('apply_alternative', `Restore corrected ${kind}`, 'neutral')],
  };
}

function competingParts(d: CompetingCorrectionDetail, names: ConflictNames): Parts {
  const kind = d.entryKind;
  const keptDev = d.kept ? names.device(d.kept.deviceId) : 'another counter';
  const otherDev = names.device(d.other.deviceId);
  return {
    title: `${cap(kind)} corrected on 2 counters`,
    description: `${keptDev} and ${otherDev} both corrected the same ${kind}. The first correction (${keptDev}) is kept.`,
    versions: [
      ...(d.kept ? [{ label: 'Kept', deviceName: keptDev, at: d.kept.wallTime, fields: entryFields(d.kept) }] : []),
      { label: 'Other correction', deviceName: otherDev, at: d.other.wallTime, fields: entryFields(d.other) },
    ],
    actions: [act('accept', 'Keep this correction', 'primary'), act('apply_alternative', 'Use other correction', 'neutral')],
  };
}

function dupPaymentParts(d: DuplicatePaymentDetail, names: ConflictNames, customerName: string): Parts {
  const amount = formatPaise(d.amountPaise);
  const dev1 = names.device(d.first.deviceId);
  const dev2 = names.device(d.second.deviceId);
  const fields = (p: PaymentVersion) => [
    { label: 'Amount', value: amount },
    { label: 'Method', value: p.method ?? 'None' },
  ];
  return {
    title: 'Possible duplicate payment',
    description: `Possible duplicate payment ${amount} from ${customerName} (${dev1} and ${dev2}).`,
    versions: [
      { label: 'First', deviceName: dev1, at: d.first.wallTime, fields: fields(d.first) },
      { label: 'Second', deviceName: dev2, at: d.second.wallTime, fields: fields(d.second) },
    ],
    actions: [act('apply_alternative', 'Void the second one', 'danger'), act('accept', 'Both are real', 'neutral')],
  };
}

function dupCustomerParts(d: DuplicateCustomerDetail, names: ConflictNames): Parts {
  const [a, b] = d.customers;
  const one = (c: CustomerVersion) => `${names.customer(c.customerId)} (${names.device(c.deviceId)})`;
  const fields = (c: CustomerVersion) => [
    { label: 'Name', value: names.customer(c.customerId) },
    { label: 'Phone', value: c.phone ?? 'None' },
  ];
  return {
    title: 'Possible duplicate customer',
    description: `Possible duplicate: ${one(a)} and ${one(b)}.`,
    versions: [
      { label: 'Customer 1', deviceName: names.device(a.deviceId), at: a.wallTime, fields: fields(a) },
      { label: 'Customer 2', deviceName: names.device(b.deviceId), at: b.wallTime, fields: fields(b) },
    ],
    actions: [act('apply_alternative', 'Merge', 'primary'), act('accept', 'Different people', 'neutral')],
  };
}

function qty(milli: number, unit: Unit | null): string {
  return unit ? formatQty(milli, unit) : String(milli / 1000);
}

function oversellParts(d: OversellDetail, names: ConflictNames): Parts {
  const product = names.product(d.productId);
  return {
    title: `Oversold ${product}`,
    description: `Oversold ${product} by ${qty(-d.stockAfterMilli, d.unit)}. Stock is now ${qty(d.stockNowMilli, d.unit)}.`,
    versions: [
      {
        label: 'Sale',
        deviceName: names.device(d.sale.deviceId),
        at: d.sale.wallTime,
        fields: [
          { label: 'Sold', value: qty(d.qtyMilli, d.unit) },
          { label: 'Stock before', value: qty(d.stockBeforeMilli, d.unit) },
          { label: 'Stock after', value: qty(d.stockAfterMilli, d.unit) },
        ],
      },
    ],
    actions: [act('accept', 'Acknowledge', 'primary')],
  };
}

function archivedParts(d: ArchivedWithBalanceDetail, names: ConflictNames, customerName: string): Parts {
  const dev = names.device(d.archivedBy.deviceId);
  return {
    title: 'Archived customer has a balance',
    description: `${customerName} was archived on ${dev} but still has a balance of ${formatPaise(d.balancePaise)}.`,
    versions: [{ label: 'Archived', deviceName: dev, at: d.archivedBy.wallTime, fields: [{ label: 'Balance', value: formatPaise(d.balancePaise) }] }],
    actions: [act('apply_alternative', 'Unarchive', 'primary'), act('accept', 'Keep archived', 'neutral')],
  };
}

function cap(s: string): string {
  return s.length > 0 ? s[0]!.toUpperCase() + s.slice(1) : s;
}

/** Screen model for one conflict record (plan.md 8.4). Names come from the caller (device, customer, product tables). */
export function buildConflictView(record: ConflictRecord, names: ConflictNames, resolution: ResolutionState | null): ConflictView {
  const customerName = record.customerId ? names.customer(record.customerId) : 'Customer';
  const d = record.detail;
  let parts: Parts;
  switch (record.kind) {
    case 'field':
      parts = fieldParts(d as FieldConflictDetail, names);
      break;
    case 'stale_adjustment':
      parts = staleParts(d as StaleAdjustmentDetail, names, customerName);
      break;
    case 'void_vs_correct':
      parts = voidParts(d as VoidVsCorrectDetail, names);
      break;
    case 'competing_correction':
      parts = competingParts(d as CompetingCorrectionDetail, names);
      break;
    case 'duplicate_payment':
      parts = dupPaymentParts(d as DuplicatePaymentDetail, names, customerName);
      break;
    case 'duplicate_customer':
      parts = dupCustomerParts(d as DuplicateCustomerDetail, names);
      break;
    case 'oversell':
      parts = oversellParts(d as OversellDetail, names);
      break;
    case 'archived_with_balance':
      parts = archivedParts(d as ArchivedWithBalanceDetail, names, customerName);
      break;
  }
  return {
    id: record.id,
    kind: record.kind,
    status: resolution ? 'resolved' : 'open',
    customerId: record.customerId,
    productId: record.productId,
    detectedAt: atOf(record.detectedHlc),
    ...parts,
    resolution: resolution ? { action: resolution.action, at: resolution.wallTime, deviceName: names.device(resolution.deviceId) } : null,
  };
}
