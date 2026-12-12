// Op validation for the server (plan.md 6.3, 6.6): shape (zod), then rules against the shop's accepted log.
import { z } from 'zod';
import { OpSchema, saleTotalsOk, type Op } from '../model/ops';
import type { RejectCode } from '../model/api';
import { WALKIN_CUSTOMER_ID } from '../model/primitives';

export type ShapeResult = { ok: true; op: Op } | { ok: false; code: RejectCode; message: string };
export type ServerCheck = { ok: true } | { ok: false; code: RejectCode; message: string };

/** IDs the server has accepted so far for one shop (rebuilt from the ops table at startup). */
export type KnownSets = {
  customers: Set<string>;
  products: Set<string>;
  /** entryId -> owning customer and kind */
  entries: Map<string, { customerId: string; kind: 'sale' | 'payment' | 'adjustment' }>;
  moves: Set<string>;
};

export function emptyKnownSets(): KnownSets {
  return { customers: new Set(), products: new Set(), entries: new Map(), moves: new Set() };
}

/**
 * Parse an op. A well-formed op that fails only a value rule (a refine: sale totals, adjust target = expected + delta,
 * delta != 0, merge source != target) is INVALID_VALUE; anything else malformed is INVALID_SCHEMA.
 */
export function validateOpShape(raw: unknown): ShapeResult {
  const r = OpSchema.safeParse(raw);
  if (r.success) return { ok: true, op: r.data };
  const onlyRules = r.error.issues.length > 0 && r.error.issues.every((i) => i.code === 'custom');
  return { ok: false, code: onlyRules ? 'INVALID_VALUE' : 'INVALID_SCHEMA', message: z.prettifyError(r.error).slice(0, 500) };
}

const OK: ServerCheck = { ok: true };
const fail = (code: RejectCode, message: string): ServerCheck => ({ ok: false, code, message });

function customerKnown(known: KnownSets, id: string): boolean {
  return id === WALKIN_CUSTOMER_ID || known.customers.has(id);
}

function checkLines(known: KnownSets, lines: readonly { productId: string }[]): ServerCheck {
  for (const l of lines) if (!known.products.has(l.productId)) return fail('UNKNOWN_REFERENCE', `unknown product ${l.productId}`);
  return OK;
}

function checkNewEntry(known: KnownSets, entryId: string): ServerCheck {
  return known.entries.has(entryId) ? fail('DUPLICATE_ENTITY_ID', `entry ${entryId} already exists`) : OK;
}

function checkCustomer(known: KnownSets, customerId: string): ServerCheck {
  return customerKnown(known, customerId) ? OK : fail('UNKNOWN_REFERENCE', `unknown customer ${customerId}`);
}

function checkTarget(known: KnownSets, entryId: string, customerId: string): ServerCheck {
  const t = known.entries.get(entryId);
  if (!t) return fail('UNKNOWN_REFERENCE', `unknown entry ${entryId}`);
  if (t.customerId !== customerId) return fail('UNKNOWN_REFERENCE', `entry ${entryId} belongs to another customer`);
  return OK;
}

const first = (...checks: (() => ServerCheck)[]): ServerCheck => {
  for (const c of checks) {
    const r = c();
    if (!r.ok) return r;
  }
  return OK;
};

/**
 * Rules for an op that already passed validateOpShape, checked against the IDs the shop has accepted so far:
 * author is the authenticated device (WRONG_DEVICE); knownSeq <= maxSeq (INVALID_VALUE); referenced customers
 * (walk-in included), products and entries exist, a void or correction names an entry of the same customer and a
 * correction keeps the target's kind (UNKNOWN_REFERENCE); created IDs are unused (DUPLICATE_ENTITY_ID); walk-in is never
 * updated, merged or adjusted (NOT_ALLOWED); sale totals add up (INVALID_VALUE). conflict.resolve and settings.update
 * reference nothing that must exist.
 */
export function validateOpForServer(op: Op, known: KnownSets, ctx: { authDeviceId: string; maxSeq: number }): ServerCheck {
  if (op.deviceId !== ctx.authDeviceId) return fail('WRONG_DEVICE', `op author ${op.deviceId} is not the signed-in device`);
  if (op.knownSeq > ctx.maxSeq) return fail('INVALID_VALUE', `knownSeq ${op.knownSeq} is ahead of the server (${ctx.maxSeq})`);
  switch (op.type) {
    case 'customer.create':
      return customerKnown(known, op.payload.customerId) ? fail('DUPLICATE_ENTITY_ID', `customer ${op.payload.customerId} already exists`) : OK;
    case 'customer.update':
      if (op.payload.customerId === WALKIN_CUSTOMER_ID) return fail('NOT_ALLOWED', 'walk-in customer cannot be edited');
      return checkCustomer(known, op.payload.customerId);
    case 'customer.merge': {
      const { sourceId, targetId } = op.payload;
      if (sourceId === WALKIN_CUSTOMER_ID || targetId === WALKIN_CUSTOMER_ID) return fail('NOT_ALLOWED', 'walk-in customer cannot be merged');
      return first(
        () => checkCustomer(known, sourceId),
        () => checkCustomer(known, targetId),
      );
    }
    case 'product.create':
      return known.products.has(op.payload.productId) ? fail('DUPLICATE_ENTITY_ID', `product ${op.payload.productId} already exists`) : OK;
    case 'product.update':
      return known.products.has(op.payload.productId) ? OK : fail('UNKNOWN_REFERENCE', `unknown product ${op.payload.productId}`);
    case 'sale.create':
      return first(
        () => checkCustomer(known, op.payload.customerId),
        () => checkLines(known, op.payload.lines),
        () => checkNewEntry(known, op.payload.entryId),
        () => (saleTotalsOk(op.payload) ? OK : fail('INVALID_VALUE', 'sale totals do not match lines')),
      );
    case 'payment.create':
      return first(
        () => checkCustomer(known, op.payload.customerId),
        () => checkNewEntry(known, op.payload.entryId),
      );
    case 'balance.adjust':
      if (op.payload.customerId === WALKIN_CUSTOMER_ID) return fail('NOT_ALLOWED', 'walk-in balance cannot be adjusted');
      return first(
        () => checkCustomer(known, op.payload.customerId),
        () => checkNewEntry(known, op.payload.entryId),
      );
    case 'entry.void':
      return first(
        () => checkCustomer(known, op.payload.customerId),
        () => checkTarget(known, op.payload.targetEntryId, op.payload.customerId),
      );
    case 'entry.correct': {
      const p = op.payload;
      const r = p.replacement;
      return first(
        () => checkCustomer(known, p.customerId),
        () => checkTarget(known, p.targetEntryId, p.customerId),
        () => (known.entries.get(p.targetEntryId)?.kind === r.kind ? OK : fail('UNKNOWN_REFERENCE', `a ${r.kind} cannot replace this entry`)),
        () => (r.kind === 'sale' ? checkLines(known, r.lines) : OK),
        () => checkNewEntry(known, r.entryId),
        () => (r.kind !== 'sale' || saleTotalsOk(r) ? OK : fail('INVALID_VALUE', 'sale totals do not match lines')),
      );
    }
    case 'stock.adjust':
      return first(
        () => (known.products.has(op.payload.productId) ? OK : fail('UNKNOWN_REFERENCE', `unknown product ${op.payload.productId}`)),
        () => (known.moves.has(op.payload.moveId) ? fail('DUPLICATE_ENTITY_ID', `stock move ${op.payload.moveId} already exists`) : OK),
      );
    case 'conflict.resolve':
    case 'settings.update':
      return OK;
  }
}

/** Shape + rules in one call (what the server's push loop needs). */
export function validateRawOpForServer(
  raw: unknown,
  known: KnownSets,
  ctx: { authDeviceId: string; maxSeq: number },
): ShapeResult {
  const shape = validateOpShape(raw);
  if (!shape.ok) return shape;
  const rules = validateOpForServer(shape.op, known, ctx);
  return rules.ok ? shape : rules;
}

/** Record the IDs an accepted op creates. */
export function addToKnown(known: KnownSets, op: Op): void {
  switch (op.type) {
    case 'customer.create':
      known.customers.add(op.payload.customerId);
      break;
    case 'product.create':
      known.products.add(op.payload.productId);
      break;
    case 'sale.create':
      known.entries.set(op.payload.entryId, { customerId: op.payload.customerId, kind: 'sale' });
      break;
    case 'payment.create':
      known.entries.set(op.payload.entryId, { customerId: op.payload.customerId, kind: 'payment' });
      break;
    case 'balance.adjust':
      known.entries.set(op.payload.entryId, { customerId: op.payload.customerId, kind: 'adjustment' });
      break;
    case 'entry.correct':
      known.entries.set(op.payload.replacement.entryId, { customerId: op.payload.customerId, kind: op.payload.replacement.kind });
      break;
    case 'stock.adjust':
      known.moves.add(op.payload.moveId);
      break;
    default:
      break;
  }
}
