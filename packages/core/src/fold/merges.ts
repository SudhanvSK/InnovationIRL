// Customer merges (union-find, order independent), duplicate customers and archived-with-balance (plan.md 7.2, scenario 9).
import type { SeqOp } from '../model/ops';
import { canonicalOps, compareStr, concurrent, maxHlc, type FieldWriter } from './canonical';
import { addConflict, conflictId, makeConflict, versionOf, type CustomerVersion } from './conflicts';
import type { CustomerCreateInfo } from './customers';
import type { ConflictRecord, CustomerState } from './types';

export type MergeCustomer = { id: string; createdHlc: string };

export type MergeResult = {
  /** Representative of every customer passed in (itself when not merged). */
  repOf: Map<string, string>;
  /** Groups of 2 or more: representative -> member ids sorted by id (the representative included). */
  groups: Map<string, string[]>;
};

/**
 * Union every customer.merge(source, target) whose two customers exist. The partition does not depend on the order
 * of merges; the representative of a group is the member with the smallest (createdHlc, id).
 */
export function foldMerges(customers: readonly MergeCustomer[], mergeOps: readonly SeqOp[]): MergeResult {
  const created = new Map<string, string>();
  for (const c of customers) created.set(c.id, c.createdHlc);
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.has(r) && parent.get(r) !== r) r = parent.get(r)!;
    let y = x;
    while (y !== r) {
      const next = parent.get(y)!;
      parent.set(y, r);
      y = next;
    }
    return r;
  };
  for (const op of canonicalOps(mergeOps)) {
    if (op.type !== 'customer.merge') continue;
    const { sourceId, targetId } = op.payload;
    if (!created.has(sourceId) || !created.has(targetId)) continue;
    const a = find(sourceId);
    const b = find(targetId);
    if (a !== b) parent.set(a < b ? b : a, a < b ? a : b);
  }
  const members = new Map<string, string[]>();
  for (const id of created.keys()) {
    const root = find(id);
    const list = members.get(root);
    if (list) list.push(id);
    else members.set(root, [id]);
  }
  const repOf = new Map<string, string>();
  const groups = new Map<string, string[]>();
  for (const list of members.values()) {
    let rep = list[0]!;
    for (const id of list) {
      const h = created.get(id)!;
      const rh = created.get(rep)!;
      if (h < rh || (h === rh && id < rep)) rep = id;
    }
    for (const id of list) repOf.set(id, rep);
    if (list.length > 1) groups.set(rep, [...list].sort(compareStr));
  }
  return { repOf, groups };
}

/** Group balance per representative: sum of member balances. Customers outside any group keep their own balance. */
export function groupBalances(repOf: ReadonlyMap<string, string>, ownBalance: (customerId: string) => number): Map<string, number> {
  const out = new Map<string, number>();
  for (const [id, rep] of repOf) out.set(rep, (out.get(rep) ?? 0) + ownBalance(id));
  return out;
}

/**
 * duplicate_customer:<minId>:<maxId>: two customer.create ops, concurrent, not in the same merge group, with the
 * same phone (non-null) or the same normalized name.
 */
export function detectDuplicateCustomers(creates: readonly CustomerCreateInfo[], repOf: ReadonlyMap<string, string>): ConflictRecord[] {
  const byPhone = new Map<string, CustomerCreateInfo[]>();
  const byName = new Map<string, CustomerCreateInfo[]>();
  const add = (m: Map<string, CustomerCreateInfo[]>, k: string, c: CustomerCreateInfo) => {
    const l = m.get(k);
    if (l) l.push(c);
    else m.set(k, [c]);
  };
  for (const c of creates) {
    if (c.phone) add(byPhone, c.phone, c);
    add(byName, c.nameNorm, c);
  }
  const pairs = new Map<string, { a: CustomerCreateInfo; b: CustomerCreateInfo; phone: boolean; name: boolean }>();
  const scan = (m: Map<string, CustomerCreateInfo[]>, on: 'phone' | 'name') => {
    for (const list of m.values()) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const x = list[i]!;
          const y = list[j]!;
          if (x.customerId === y.customerId || !concurrent(x, y)) continue;
          const rx = repOf.get(x.customerId) ?? x.customerId;
          const ry = repOf.get(y.customerId) ?? y.customerId;
          if (rx === ry) continue;
          const [a, b] = x.customerId < y.customerId ? [x, y] : [y, x];
          const key = conflictId.duplicateCustomer(a.customerId, b.customerId);
          const prev = pairs.get(key) ?? { a, b, phone: false, name: false };
          prev[on] = true;
          pairs.set(key, prev);
        }
      }
    }
  };
  scan(byPhone, 'phone');
  scan(byName, 'name');
  const cv = (c: CustomerCreateInfo): CustomerVersion => ({ ...versionOf(c), customerId: c.customerId, name: c.name, phone: c.phone });
  const out: ConflictRecord[] = [];
  for (const [id, p] of [...pairs.entries()].sort((x, y) => compareStr(x[0], y[0]))) {
    out.push(
      makeConflict(id, 'duplicate_customer', { customerId: p.a.customerId }, maxHlc(p.a.hlc, p.b.hlc), {
        matchedOn: p.phone && p.name ? 'phone_and_name' : p.phone ? 'phone' : 'name',
        customers: [cv(p.a), cv(p.b)],
      }),
    );
  }
  return out;
}

/**
 * archived_with_balance:<id>:<U.opId>: customer archived (U = the op that set archived) while its group balance is not 0.
 * `groupBalanceOf` gives the balance of the customer's merge group (its own balance when not merged).
 */
export function detectArchivedWithBalance(
  customers: Iterable<CustomerState>,
  archivedBy: ReadonlyMap<string, FieldWriter>,
  groupBalanceOf: (customerId: string) => number,
): ConflictRecord[] {
  const out = new Map<string, ConflictRecord>();
  for (const c of customers) {
    if (!c.archived) continue;
    const u = archivedBy.get(c.id);
    if (!u) continue;
    const balancePaise = groupBalanceOf(c.id);
    if (balancePaise === 0) continue;
    addConflict(
      out,
      makeConflict(conflictId.archivedWithBalance(c.id, u.opId), 'archived_with_balance', { customerId: c.id }, u.hlc, {
        customerId: c.id,
        archivedBy: versionOf(u),
        balancePaise,
      }),
    );
  }
  return [...out.values()].sort((a, b) => compareStr(a.id, b.id));
}
