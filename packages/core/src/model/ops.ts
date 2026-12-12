// Contract: plan.md section 8.1 (ops). Frozen after Phase 0; only Track A changes it.
import { z } from 'zod';
import { lineTotalOf } from '../lib/money';
import {
  AmountPaise,
  CustomerFields,
  DeviceId,
  HlcStr,
  Id,
  Int,
  LIMITS,
  Name,
  Note,
  PaymentBody,
  Phone,
  ProductFields,
  SaleBody,
  SettingsFields,
  SignedPaise,
  StockMilli,
  StockReason,
  Unit,
  UnitPricePaise,
  WALKIN_CUSTOMER_ID,
  nonEmpty,
} from './primitives';

/** True when every line total equals lineTotalOf(qty, price) and the total equals the sum of lines. */
export function saleTotalsOk(body: { lines: { qtyMilli: number; unitPricePaise: number; lineTotalPaise: number }[]; totalPaise: number }): boolean {
  let sum = 0;
  for (const l of body.lines) {
    if (l.lineTotalPaise !== lineTotalOf(l.qtyMilli, l.unitPricePaise)) return false;
    sum += l.lineTotalPaise;
  }
  return sum === body.totalPaise;
}
const SALE_TOTALS_MSG = 'sale totals do not match lines';

export const Payloads = {
  'customer.create': z.object({ customerId: Id, name: Name, phone: Phone.nullable(), note: Note.nullable(), creditLimitPaise: AmountPaise.nullable() }),
  'customer.update': z.object({ customerId: Id, set: CustomerFields.partial().refine(nonEmpty, 'empty set'), prev: CustomerFields.partial() }),
  'customer.merge': z
    .object({ sourceId: Id, targetId: Id })
    .refine((p) => p.sourceId !== p.targetId, 'sourceId equals targetId')
    .refine((p) => p.sourceId !== WALKIN_CUSTOMER_ID && p.targetId !== WALKIN_CUSTOMER_ID, 'walk-in cannot be merged'),
  'product.create': z.object({
    productId: Id,
    name: Name,
    unit: Unit,
    pricePaise: UnitPricePaise,
    lowStockMilli: Int.min(0).max(LIMITS.maxQtyMilli),
    category: z.string().trim().max(30).nullable(),
    openingStockMilli: Int.min(0).max(LIMITS.maxQtyMilli),
  }),
  'product.update': z.object({ productId: Id, set: ProductFields.partial().refine(nonEmpty, 'empty set'), prev: ProductFields.partial() }),
  'sale.create': SaleBody.extend({ entryId: Id, customerId: Id, balanceBeforePaise: SignedPaise }).refine(saleTotalsOk, SALE_TOTALS_MSG),
  'payment.create': PaymentBody.extend({ entryId: Id, customerId: Id, balanceBeforePaise: SignedPaise }),
  'balance.adjust': z
    .object({
      entryId: Id,
      customerId: Id,
      deltaPaise: Int.min(-LIMITS.maxAmountPaise).max(LIMITS.maxAmountPaise),
      expectedBalancePaise: SignedPaise,
      targetBalancePaise: SignedPaise,
      reason: Name,
    })
    .refine((p) => p.deltaPaise !== 0, 'deltaPaise must not be 0')
    .refine((p) => p.targetBalancePaise === p.expectedBalancePaise + p.deltaPaise, 'target must equal expected + delta'),
  'entry.void': z.object({ targetEntryId: Id, customerId: Id, reason: Name }),
  'entry.correct': z
    .object({
      targetEntryId: Id,
      customerId: Id,
      reason: Name,
      replacement: z.discriminatedUnion('kind', [
        SaleBody.extend({ kind: z.literal('sale'), entryId: Id }),
        PaymentBody.extend({ kind: z.literal('payment'), entryId: Id }),
      ]),
    })
    .refine((p) => p.replacement.kind !== 'sale' || saleTotalsOk(p.replacement), SALE_TOTALS_MSG),
  'stock.adjust': z
    .object({
      moveId: Id,
      productId: Id,
      deltaMilli: Int.min(-LIMITS.maxQtyMilli).max(LIMITS.maxQtyMilli),
      reason: StockReason,
      expectedStockMilli: StockMilli.nullable(),
      note: Note.nullable(),
    })
    .refine((p) => p.deltaMilli !== 0, 'deltaMilli must not be 0'),
  'conflict.resolve': z.object({ conflictId: z.string().min(3).max(300), action: z.enum(['accept', 'apply_alternative', 'dismiss']), note: Note.nullable() }),
  'settings.update': z.object({ set: SettingsFields.partial().refine(nonEmpty, 'empty set'), prev: SettingsFields.partial() }),
} as const;

const envelope = {
  opId: Id,
  deviceId: DeviceId,
  hlc: HlcStr,
  wallTime: Int.min(0),
  knownSeq: Int.min(0),
  v: z.literal(1),
};
export const OpSchema = z.discriminatedUnion('type', [
  z.object({ ...envelope, type: z.literal('customer.create'), payload: Payloads['customer.create'] }),
  z.object({ ...envelope, type: z.literal('customer.update'), payload: Payloads['customer.update'] }),
  z.object({ ...envelope, type: z.literal('customer.merge'), payload: Payloads['customer.merge'] }),
  z.object({ ...envelope, type: z.literal('product.create'), payload: Payloads['product.create'] }),
  z.object({ ...envelope, type: z.literal('product.update'), payload: Payloads['product.update'] }),
  z.object({ ...envelope, type: z.literal('sale.create'), payload: Payloads['sale.create'] }),
  z.object({ ...envelope, type: z.literal('payment.create'), payload: Payloads['payment.create'] }),
  z.object({ ...envelope, type: z.literal('balance.adjust'), payload: Payloads['balance.adjust'] }),
  z.object({ ...envelope, type: z.literal('entry.void'), payload: Payloads['entry.void'] }),
  z.object({ ...envelope, type: z.literal('entry.correct'), payload: Payloads['entry.correct'] }),
  z.object({ ...envelope, type: z.literal('stock.adjust'), payload: Payloads['stock.adjust'] }),
  z.object({ ...envelope, type: z.literal('conflict.resolve'), payload: Payloads['conflict.resolve'] }),
  z.object({ ...envelope, type: z.literal('settings.update'), payload: Payloads['settings.update'] }),
]);
export type Op = z.infer<typeof OpSchema>;
export type OpType = Op['type'];
export type OpOf<T extends OpType> = Extract<Op, { type: T }>;
export type PayloadOf<T extends OpType> = OpOf<T>['payload'];
export type SeqOp = Op & { serverSeq: number | null }; // null = not yet acknowledged by the server

export const OP_TYPES = OpSchema.options.map((o) => o.shape.type.value) as OpType[];
