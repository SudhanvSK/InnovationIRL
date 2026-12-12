// Contract: plan.md section 8.1. Frozen after Phase 0; only Track A changes it.
import { z } from 'zod';

export const LIMITS = {
  maxAmountPaise: 100_000_000, // Rs 10,00,000 per entry
  maxUnitPricePaise: 10_000_000, // Rs 1,00,000
  maxQtyMilli: 10_000_000, // 10,000 units
  maxLinesPerSale: 50,
  maxOpsPerPush: 200,
  pushBatchSize: 100,
  maxPullLimit: 1000,
  nameMax: 60,
  noteMax: 200,
} as const;
export const WALKIN_CUSTOMER_ID = '00000000-0000-7000-8000-000000000001';

export const Id = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
export const DeviceId = z.string().regex(/^d[0-9a-z]{9}$/);
export const HlcStr = z.string().regex(/^\d{13}-[0-9a-z]{4}-d[0-9a-z]{9}$/);
export const Int = z.number().int();
export const AmountPaise = Int.min(1).max(LIMITS.maxAmountPaise);
export const SignedPaise = Int.min(-1_000_000_000_000).max(1_000_000_000_000);
export const UnitPricePaise = Int.min(1).max(LIMITS.maxUnitPricePaise);
export const QtyMilli = Int.min(1).max(LIMITS.maxQtyMilli);
export const StockMilli = Int.min(-1_000_000_000).max(1_000_000_000);
export const Unit = z.enum(['pcs', 'kg', 'g', 'l', 'ml', 'pack', 'dozen']);
export const PayMethod = z.enum(['cash', 'upi', 'other']);
export const StockReason = z.enum(['restock', 'count', 'damage', 'return', 'other']);
export const Name = z.string().trim().min(1).max(LIMITS.nameMax);
export const Phone = z.string().regex(/^[6-9]\d{9}$/); // normalized Indian mobile, 10 digits
export const Note = z.string().trim().max(LIMITS.noteMax);
export const UpiId = z.string().regex(/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,64}$/);

export type Unit = z.infer<typeof Unit>;
export type PayMethod = z.infer<typeof PayMethod>;
export type StockReason = z.infer<typeof StockReason>;

export const CustomerFields = z.object({
  name: Name,
  phone: Phone.nullable(),
  note: Note.nullable(),
  creditLimitPaise: AmountPaise.nullable(),
  archived: z.boolean(),
});
export const ProductFields = z.object({
  name: Name,
  unit: Unit,
  pricePaise: UnitPricePaise,
  lowStockMilli: Int.min(0).max(LIMITS.maxQtyMilli),
  category: z.string().trim().max(30).nullable(),
  archived: z.boolean(),
});
export const SettingsFields = z.object({
  shopName: Name,
  ownerPhone: Phone.nullable(),
  upiId: UpiId.nullable(),
  lowStockDefaultMilli: Int.min(0).max(LIMITS.maxQtyMilli),
  reminderFooter: Note.nullable(),
});
export type CustomerFields = z.infer<typeof CustomerFields>;
export type ProductFields = z.infer<typeof ProductFields>;
export type SettingsFields = z.infer<typeof SettingsFields>;

export const nonEmpty = (o: object) => Object.keys(o).length > 0;

export const SaleLine = z.object({
  productId: Id,
  name: Name,
  unit: Unit,
  qtyMilli: QtyMilli,
  unitPricePaise: UnitPricePaise,
  lineTotalPaise: AmountPaise,
});
// refine (applied in ops.ts): lineTotalPaise === lineTotalOf(qtyMilli, unitPricePaise); totalPaise === sum(lineTotalPaise)
export const SaleBody = z.object({
  lines: z.array(SaleLine).min(1).max(LIMITS.maxLinesPerSale),
  totalPaise: AmountPaise,
  note: Note.nullable(),
});
export const PaymentBody = z.object({ amountPaise: AmountPaise, method: PayMethod, note: Note.nullable() });
export type SaleLine = z.infer<typeof SaleLine>;
export type SaleBody = z.infer<typeof SaleBody>;
export type PaymentBody = z.infer<typeof PaymentBody>;
