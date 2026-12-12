// State produced by the pure fold (plan.md 7.2). Collections are keyed by id; iterate them sorted by id.
import type { PayMethod, Unit } from '../model/primitives';
import type { ConflictAction, ConflictKind, EntryKind, EntryStatus } from '../model/views';

export type CustomerState = {
  id: string;
  name: string;
  phone: string | null;
  note: string | null;
  creditLimitPaise: number | null;
  archived: boolean;
  mergedIntoId: string | null;
  createdHlc: string;
  createdAt: number;
  createdByDevice: string;
  updatedHlc: string;
};

export type EntryLineState = { productId: string; name: string; unit: Unit; qtyMilli: number; unitPricePaise: number; lineTotalPaise: number };

export type EntryState = {
  id: string;
  customerId: string;
  kind: EntryKind;
  amountPaise: number; // signed effect on balance: sale +, payment -, adjustment +/-
  status: EntryStatus;
  replacesId: string | null;
  rootId: string;
  method: PayMethod | null;
  note: string | null;
  reason: string | null;
  hlc: string;
  wallTime: number;
  dayKey: string;
  deviceId: string;
  opId: string;
  lines: EntryLineState[];
};

export type ProductState = {
  id: string;
  name: string;
  unit: Unit;
  pricePaise: number;
  lowStockMilli: number;
  category: string | null;
  archived: boolean;
  stockMilli: number;
  soldCount: number;
  createdHlc: string;
  createdAt: number;
  updatedHlc: string;
};

export type ConflictRecord = {
  id: string;
  kind: ConflictKind;
  customerId: string | null;
  productId: string | null;
  detectedHlc: string;
  detail: object;
};

export type ResolutionState = { conflictId: string; opId: string; action: ConflictAction; hlc: string; deviceId: string; wallTime: number };

export type ShopState = {
  customers: Map<string, CustomerState>;
  products: Map<string, ProductState>;
  entries: Map<string, EntryState>;
  conflicts: Map<string, ConflictRecord>;
  resolutions: Map<string, ResolutionState>;
  settings: Map<string, { value: unknown; hlc: string }>;
  /** Balance per customer id; a merge representative holds the group balance. */
  balances: Map<string, number>;
  /** Stock per product id, in qtyMilli. */
  stock: Map<string, number>;
};

export function emptyShopState(): ShopState {
  return {
    customers: new Map(),
    products: new Map(),
    entries: new Map(),
    conflicts: new Map(),
    resolutions: new Map(),
    settings: new Map(),
    balances: new Map(),
    stock: new Map(),
  };
}
