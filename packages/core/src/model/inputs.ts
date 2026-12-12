// Contract: plan.md section 8.5 (inputs of the write API).
import type { PayMethod, StockReason, Unit } from './primitives';
import type { ConflictAction, ShopSettings } from './views';

export type SaleInput = { customerId: string; lines: { productId: string; qtyMilli: number; unitPricePaise: number }[]; note?: string | null; paidNowPaise?: number; paidMethod?: PayMethod };
export type PaymentInput = { customerId: string; amountPaise: number; method: PayMethod; note?: string | null };
export type CustomerInput = { name: string; phone?: string | null; note?: string | null; creditLimitPaise?: number | null };
export type ProductInput = { name: string; unit: Unit; pricePaise: number; lowStockMilli: number; category?: string | null; openingStockMilli?: number };
export type StockAdjustInput = { productId: string; mode: 'delta' | 'count'; valueMilli: number; reason: StockReason; note?: string | null };
export type AdjustBalanceInput = { customerId: string; targetBalancePaise: number; reason: string };
export type VoidEntryInput = { entryId: string; reason: string };
export type CorrectEntryInput = {
  entryId: string;
  reason: string;
  sale?: Omit<SaleInput, 'customerId' | 'paidNowPaise' | 'paidMethod'>;
  payment?: Omit<PaymentInput, 'customerId'>;
};
export type MergeCustomersInput = { sourceId: string; targetId: string };
export type ResolveConflictInput = { conflictId: string; action: ConflictAction; note?: string | null };
export type ProductUpdateInput = Partial<ProductInput & { archived: boolean }>;
export type SettingsInput = Partial<ShopSettings>;
