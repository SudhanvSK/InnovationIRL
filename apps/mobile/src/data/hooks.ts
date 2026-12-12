// Read hooks (plan.md 8.6). Each calls engine.q.* and re-runs after every write or sync.
import type {
  AuditCategory,
  AuditItem,
  ConflictView,
  CustomerDetail,
  CustomerListItem,
  CustomerStatement,
  DashboardView,
  EntryDetail,
  EntryListItem,
  OutboxItem,
  ProductDetail,
  ProductListItem,
  ShopSettings,
  StockMoveItem,
  SyncInfo,
} from '@khata/core';
import { useSyncStore } from '@/state/syncStore';
import { getEngine } from './engine';
import { useQuery } from './useQuery';

export function useCustomers(p: { search?: string; sort?: 'name' | 'balance' | 'recent'; includeArchived?: boolean } = {}): CustomerListItem[] {
  return useQuery(() => getEngine().q.customers(p), [p.search, p.sort, p.includeArchived]);
}
export function useCustomer(id: string): CustomerDetail | null {
  return useQuery(() => getEngine().q.customer(id), [id]);
}
export function useCustomerEntries(customerId: string): EntryListItem[] {
  return useQuery(() => getEngine().q.customerEntries(customerId), [customerId]);
}
export function useEntry(id: string): EntryDetail | null {
  return useQuery(() => getEngine().q.entry(id), [id]);
}
export function useProducts(p: { search?: string; lowOnly?: boolean; includeArchived?: boolean } = {}): ProductListItem[] {
  return useQuery(() => getEngine().q.products(p), [p.search, p.lowOnly, p.includeArchived]);
}
export function useProduct(id: string): ProductDetail | null {
  return useQuery(() => getEngine().q.product(id), [id]);
}
export function useStockMoves(productId: string): StockMoveItem[] {
  return useQuery(() => getEngine().q.stockMoves(productId), [productId]);
}
export function useRecentCustomers(limit = 6): CustomerListItem[] {
  return useQuery(() => getEngine().q.recentCustomers(limit), [limit]);
}
export function useFrequentProducts(limit = 12): ProductListItem[] {
  return useQuery(() => getEngine().q.frequentProducts(limit), [limit]);
}
export function useConflicts(status: 'open' | 'resolved' | 'all' = 'open'): ConflictView[] {
  return useQuery(() => getEngine().q.conflicts(status), [status]);
}
export function useConflict(id: string): ConflictView | null {
  return useQuery(() => getEngine().q.conflict(id), [id]);
}
export function useAudit(p: { category?: AuditCategory; customerId?: string; productId?: string; limit?: number } = {}): AuditItem[] {
  return useQuery(() => getEngine().q.audit(p), [p.category, p.customerId, p.productId, p.limit]);
}
export function useDashboard(dayKey?: string): DashboardView {
  return useQuery(() => getEngine().q.dashboard(dayKey), [dayKey]);
}
export function useSyncInfo(): SyncInfo {
  return useSyncStore((s) => s.info);
}
export function useOutbox(limit = 50): OutboxItem[] {
  return useQuery(() => getEngine().q.outbox(limit), [limit]);
}
export function useSettings(): ShopSettings {
  return useQuery(() => getEngine().q.settings(), []);
}
export function useCustomerStatement(customerId: string): CustomerStatement | null {
  return useQuery(() => getEngine().q.customerStatement(customerId), [customerId]);
}
