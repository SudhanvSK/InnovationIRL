// Contract: plan.md section 8.4 (view models for screens). Frozen after Phase 0.
import type { OpType } from './ops';
import type { PayMethod, Unit } from './primitives';

export type EntryKind = 'sale' | 'payment' | 'adjustment';
export type EntryStatus = 'active' | 'voided' | 'superseded' | 'conflict_voided' | 'conflict_superseded';
export type CustomerListItem = { id: string; name: string; phone: string | null; balancePaise: number; lastActivityAt: number | null; archived: boolean; mergedIntoId: string | null; hasOpenConflict: boolean; overLimit: boolean };
export type CustomerDetail = CustomerListItem & { note: string | null; creditLimitPaise: number | null; createdAt: number; createdByDeviceName: string; totalCreditPaise: number; totalPaidPaise: number };
export type SaleLineView = { productId: string; name: string; unit: Unit; qtyMilli: number; unitPricePaise: number; lineTotalPaise: number };
export type EntryListItem = { id: string; customerId: string; kind: EntryKind; amountPaise: number; status: EntryStatus; at: number; dayKey: string; deviceName: string; method: PayMethod | null; note: string | null; itemCount: number; summary: string; isCorrection: boolean };
export type EntryDetail = EntryListItem & { lines: SaleLineView[]; reason: string | null; history: EntryListItem[]; canVoid: boolean; canCorrect: boolean; customerName: string };
export type ProductListItem = { id: string; name: string; unit: Unit; pricePaise: number; stockMilli: number; lowStockMilli: number; isLow: boolean; isNegative: boolean; category: string | null; archived: boolean };
export type ProductDetail = ProductListItem & { createdAt: number; soldCount: number };
export type StockMoveItem = { id: string; productId: string; kind: 'opening' | 'sale' | 'restock' | 'count' | 'damage' | 'return' | 'other'; deltaMilli: number; at: number; deviceName: string; note: string | null; entryId: string | null; active: boolean };
export type ConflictKind = 'field' | 'stale_adjustment' | 'void_vs_correct' | 'competing_correction' | 'duplicate_payment' | 'duplicate_customer' | 'oversell' | 'archived_with_balance';
export type ConflictAction = 'accept' | 'apply_alternative' | 'dismiss';
export type ConflictView = {
  id: string;
  kind: ConflictKind;
  status: 'open' | 'resolved';
  title: string;
  description: string;
  customerId: string | null;
  productId: string | null;
  detectedAt: number;
  versions: { label: string; deviceName: string; at: number; fields: { label: string; value: string }[] }[];
  actions: { action: ConflictAction; label: string; tone: 'primary' | 'neutral' | 'danger' }[];
  resolution: { action: ConflictAction; at: number; deviceName: string } | null;
};
export type AuditCategory = 'sale' | 'payment' | 'adjustment' | 'stock' | 'customer' | 'product' | 'conflict' | 'sync' | 'security' | 'settings' | 'system';
export type AuditItem = { id: number; at: number; hlc: string; category: AuditCategory; action: string; summary: string; deviceName: string; origin: 'local' | 'remote' | 'system'; opId: string | null; customerId: string | null; productId: string | null; entryId: string | null; before: Record<string, unknown> | null; after: Record<string, unknown> | null };
export type DashboardView = { dayKey: string; creditSalesPaise: number; cashSalesPaise: number; collectedPaise: number; receivablePaise: number; salesCount: number; lowStockCount: number; openConflictCount: number; pendingOpCount: number };
export type OutboxItem = { opId: string; type: OpType; hlc: string; wallTime: number; status: 'pending' | 'acked' | 'rejected'; serverSeq: number | null; rejectCode: string | null; summary: string };
export type SyncStatus = 'offline' | 'idle' | 'syncing' | 'verified' | 'mismatch' | 'error' | 'unregistered';
export type SyncInfo = { status: SyncStatus; pendingCount: number; rejectedCount: number; lastSyncAt: number | null; lastError: string | null; cursor: number; localChecksum: string; serverChecksum: string | null; forceOffline: boolean; registered: boolean; shopName: string | null; deviceId: string; deviceName: string; serverUrl: string };
export type ShopSettings = { shopName: string; ownerPhone: string | null; upiId: string | null; lowStockDefaultMilli: number; reminderFooter: string | null };
export type CustomerStatement = {
  shop: { name: string; phone: string | null; upiId: string | null };
  customer: { id: string; name: string; phone: string | null };
  balancePaise: number;
  asOf: number;
  lastPaymentAt: number | null;
  entries: { at: number; dayKey: string; kind: EntryKind; amountPaise: number; method: PayMethod | null; note: string | null; lines: SaleLineView[] }[];
};
export type IntegrityReport = {
  ok: boolean;
  checkedAt: number;
  durationMs: number;
  opCount: number;
  customersChecked: number;
  productsChecked: number;
  entriesChecked: number;
  mismatches: { kind: 'balance' | 'stock' | 'entry_status' | 'conflict'; id: string; expected: string; actual: string }[];
  checksum: string;
};
export type Warning = { code: 'LOW_STOCK' | 'OUT_OF_STOCK' | 'OVER_CREDIT_LIMIT' | 'ADVANCE_PAYMENT'; message: string };
