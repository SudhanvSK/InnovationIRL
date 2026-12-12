// The pure fold (plan.md 7.2): ShopState is a function of the op SET. Dedupe by opId, drop rejected,
// sort by (hlc, opId), then replay each aggregate with the per-aggregate functions the device projector reuses.
// Cost: one sort plus linear passes per aggregate, O(n log n) overall.
import type { SeqOp } from '../model/ops';
import { WALKIN_CUSTOMER_ID } from '../model/primitives';
import { canonicalOps, sortedById } from './canonical';
import { foldCustomerProfile, walkinCustomer } from './customers';
import { foldCustomerLedger, ledgerCustomerId } from './ledger';
import { detectArchivedWithBalance, detectDuplicateCustomers, foldMerges, groupBalances } from './merges';
import { activeSaleLines, foldProduct, productIdOf } from './products';
import { foldResolutions } from './resolutions';
import { foldSettings } from './settings';
import type { ConflictRecord, CustomerState, EntryState, ProductState, ShopState } from './types';

function push<K, V>(m: Map<K, V[]>, k: K, v: V): void {
  const l = m.get(k);
  if (l) l.push(v);
  else m.set(k, [v]);
}

/**
 * Fold every op of a shop into its derived state. Same set (in any order, with any duplicates) gives the same state.
 * Ledger ops of a customer that has no create op (and is not walk-in) are ignored; so are product ops and sale lines
 * of a product that was never created (the server rejects such ops, so this only affects malformed input).
 */
export function foldShop(ops: readonly SeqOp[]): ShopState {
  const profileOps: SeqOp[] = [];
  const mergeOps: SeqOp[] = [];
  const settingsOps: SeqOp[] = [];
  const resolveOps: SeqOp[] = [];
  const ledgerOps = new Map<string, SeqOp[]>();
  const productOps = new Map<string, SeqOp[]>();
  for (const op of canonicalOps(ops)) {
    switch (op.type) {
      case 'customer.create':
      case 'customer.update':
        profileOps.push(op);
        break;
      case 'customer.merge':
        mergeOps.push(op);
        break;
      case 'settings.update':
        settingsOps.push(op);
        break;
      case 'conflict.resolve':
        resolveOps.push(op);
        break;
      default: {
        const customerId = ledgerCustomerId(op);
        if (customerId !== null) push(ledgerOps, customerId, op);
        const productId = productIdOf(op);
        if (productId !== null) push(productOps, productId, op);
      }
    }
  }

  const conflictList: ConflictRecord[] = [];

  // Customer profiles (walk-in is virtual: known to every replica without a create op).
  const profile = foldCustomerProfile(profileOps);
  conflictList.push(...profile.conflicts);
  const customers = new Map<string, CustomerState>(profile.customers);
  customers.set(WALKIN_CUSTOMER_ID, walkinCustomer());

  // Ledger, one customer at a time.
  const entries = new Map<string, EntryState>();
  const own = new Map<string, number>();
  for (const [customerId, list] of ledgerOps) {
    if (!customers.has(customerId)) continue;
    const r = foldCustomerLedger(list);
    for (const e of r.entries) if (!entries.has(e.id)) entries.set(e.id, e);
    own.set(customerId, r.balancePaise);
    conflictList.push(...r.conflicts);
  }
  const ownOf = (id: string) => own.get(id) ?? 0;

  // Merges: representative holds the group balance, members point at it.
  const merge = foldMerges(
    [...profile.customers.values()].map((c) => ({ id: c.id, createdHlc: c.createdHlc })),
    mergeOps,
  );
  const groupBal = groupBalances(merge.repOf, ownOf);
  const balances = new Map<string, number>();
  for (const id of customers.keys()) balances.set(id, ownOf(id));
  for (const rep of merge.groups.keys()) balances.set(rep, groupBal.get(rep) ?? 0);
  for (const [id, rep] of merge.repOf) {
    const c = customers.get(id);
    if (c && id !== rep) c.mergedIntoId = rep;
  }
  conflictList.push(...detectDuplicateCustomers(profile.creates, merge.repOf));
  conflictList.push(
    ...detectArchivedWithBalance(customers.values(), profile.archivedBy, (id) => {
      const rep = merge.repOf.get(id) ?? id;
      return groupBal.get(rep) ?? ownOf(id);
    }),
  );

  // Products and stock (sale lines of ACTIVE sale entries only).
  const lines = activeSaleLines(entries.values());
  const products = new Map<string, ProductState>();
  const stock = new Map<string, number>();
  for (const [productId, list] of productOps) {
    const r = foldProduct(list, lines.get(productId) ?? []);
    if (!r.product) continue;
    products.set(productId, r.product);
    stock.set(productId, r.product.stockMilli);
    conflictList.push(...r.conflicts);
  }

  const settings = foldSettings(settingsOps);
  conflictList.push(...settings.conflicts);

  const conflicts = new Map<string, ConflictRecord>();
  for (const c of conflictList) if (!conflicts.has(c.id)) conflicts.set(c.id, c);

  return {
    customers: sortedById(customers),
    products: sortedById(products),
    entries: sortedById(entries),
    conflicts: sortedById(conflicts),
    resolutions: foldResolutions(resolveOps),
    settings: settings.settings,
    balances: sortedById(balances),
    stock: sortedById(stock),
  };
}
