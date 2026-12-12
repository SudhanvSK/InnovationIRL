// Op validation for the server (plan.md 6.3). validateOpShape is complete; validateOpForServer lands in task A1.
import { z } from 'zod';
import { OpSchema, type Op } from '../model/ops';
import type { RejectCode } from '../model/api';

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

export function validateOpShape(raw: unknown): ShapeResult {
  const r = OpSchema.safeParse(raw);
  if (r.success) return { ok: true, op: r.data };
  return { ok: false, code: 'INVALID_SCHEMA', message: z.prettifyError(r.error).slice(0, 500) };
}

export function validateOpForServer(op: Op, known: KnownSets, ctx: { authDeviceId: string; maxSeq: number }): ServerCheck {
  void op;
  void known;
  void ctx;
  throw new Error('NOT_IMPLEMENTED: validateOpForServer (task A1)');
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
