// State checksum (plan.md 7.2): sha256 of a canonical text of the derived state.
// Lines are JSON arrays of primitives, sorted by id with plain code-unit order, so phone, server and tests agree.
import { sha256Hex } from '../lib/hash';
import { compareStr } from './canonical';
import type { ShopState } from './types';

function sortedKeys(m: ReadonlyMap<string, unknown>): string[] {
  return [...m.keys()].sort(compareStr);
}

/** The exact text that is hashed: customers (id, balance, archived, mergedInto, name, phone), products (id, stock, price,
 * archived), entries (id, status), conflicts (id, open|resolved). */
export function stateCanonicalText(state: ShopState): string {
  const out: string[] = ['khata-state-v1', 'customers'];
  for (const id of sortedKeys(state.customers)) {
    const c = state.customers.get(id)!;
    out.push(JSON.stringify([id, state.balances.get(id) ?? 0, c.archived ? 1 : 0, c.mergedIntoId, c.name, c.phone]));
  }
  out.push('products');
  for (const id of sortedKeys(state.products)) {
    const p = state.products.get(id)!;
    out.push(JSON.stringify([id, state.stock.get(id) ?? p.stockMilli, p.pricePaise, p.archived ? 1 : 0]));
  }
  out.push('entries');
  for (const id of sortedKeys(state.entries)) out.push(JSON.stringify([id, state.entries.get(id)!.status]));
  out.push('conflicts');
  for (const id of sortedKeys(state.conflicts)) out.push(JSON.stringify([id, state.resolutions.has(id) ? 'resolved' : 'open']));
  return out.join('\n');
}

/** Hex sha256 of stateCanonicalText. */
export function stateChecksum(state: ShopState): string {
  return sha256Hex(stateCanonicalText(state));
}
