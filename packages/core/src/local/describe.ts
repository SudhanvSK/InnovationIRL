// Plain-English history text (plan.md 5.1 audit_log). Built from the op payload only, so every device writes the same
// text for the same op. No other customer's data in a row (a row names at most its own customer).
import { formatPaise } from '../lib/money';
import { formatQty } from '../lib/qty';
import type { Op } from '../model/ops';
import { WALKIN_CUSTOMER_ID, type PayMethod, type Unit } from '../model/primitives';
import type { AuditCategory, EntryKind } from '../model/views';
import { fieldLabel } from '../fold/conflicts';

export type OpDescription = {
  category: AuditCategory;
  action: string;
  summary: string;
  customerId: string | null;
  productId: string | null;
  entryId: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
};

/** Kind of an existing entry (for void and correct texts), or null when unknown. */
export type EntryKindLookup = (entryId: string) => EntryKind | null;

const KIND_WORD: Record<EntryKind, string> = { sale: 'Sale', payment: 'Payment', adjustment: 'Balance adjustment' };
const CATEGORY_OF_KIND: Record<EntryKind, AuditCategory> = { sale: 'sale', payment: 'payment', adjustment: 'adjustment' };

export function methodLabel(m: PayMethod | null): string {
  return m === 'cash' ? 'cash' : m === 'upi' ? 'UPI' : m === 'other' ? 'other' : '';
}

function items(n: number): string {
  return n === 1 ? '1 item' : `${n} items`;
}

function fields(set: Record<string, unknown>): string {
  return Object.keys(set)
    .map((k) => fieldLabel(k).toLowerCase())
    .join(', ');
}

function qtyText(milli: number): string {
  const sign = milli > 0 ? '+' : milli < 0 ? '-' : '';
  const abs = Math.abs(milli);
  const whole = Math.floor(abs / 1000);
  const frac = abs % 1000;
  return `${sign}${whole}${frac === 0 ? '' : `.${String(frac).padStart(3, '0').replace(/0+$/, '')}`}`;
}

/** History row for one op. */
export function describeOp(op: Op, kindOf: EntryKindLookup): OpDescription {
  const base = { action: op.type, customerId: null, productId: null, entryId: null, before: null, after: null };
  switch (op.type) {
    case 'customer.create': {
      const p = op.payload;
      return { ...base, category: 'customer', summary: `Customer added: ${p.name}`, customerId: p.customerId, after: { name: p.name, phone: p.phone, creditLimitPaise: p.creditLimitPaise } };
    }
    case 'customer.update': {
      const p = op.payload;
      const keys = Object.keys(p.set);
      const summary =
        keys.length === 1 && p.set.archived !== undefined ? (p.set.archived ? 'Customer archived' : 'Customer unarchived') : `Customer updated: ${fields(p.set)}`;
      return { ...base, category: 'customer', summary, customerId: p.customerId, before: { ...p.prev }, after: { ...p.set } };
    }
    case 'customer.merge':
      return { ...base, category: 'customer', summary: 'Customers merged', customerId: op.payload.sourceId, after: { sourceId: op.payload.sourceId, targetId: op.payload.targetId } };
    case 'product.create': {
      const p = op.payload;
      return {
        ...base,
        category: 'product',
        summary: `Product added: ${p.name}`,
        productId: p.productId,
        after: { name: p.name, unit: p.unit, pricePaise: p.pricePaise, openingStockMilli: p.openingStockMilli },
      };
    }
    case 'product.update': {
      const p = op.payload;
      const keys = Object.keys(p.set);
      const summary =
        keys.length === 1 && p.set.archived !== undefined ? (p.set.archived ? 'Product archived' : 'Product unarchived') : `Product updated: ${fields(p.set)}`;
      return { ...base, category: 'product', summary, productId: p.productId, before: { ...p.prev }, after: { ...p.set } };
    }
    case 'sale.create': {
      const p = op.payload;
      const what = p.customerId === WALKIN_CUSTOMER_ID ? 'Cash sale' : 'Credit sale';
      return {
        ...base,
        category: 'sale',
        summary: `${what} ${formatPaise(p.totalPaise)}, ${items(p.lines.length)}`,
        customerId: p.customerId,
        entryId: p.entryId,
        before: { balancePaise: p.balanceBeforePaise },
        after: { balancePaise: p.balanceBeforePaise + p.totalPaise, totalPaise: p.totalPaise },
      };
    }
    case 'payment.create': {
      const p = op.payload;
      return {
        ...base,
        category: 'payment',
        summary: `Payment ${formatPaise(p.amountPaise)} (${methodLabel(p.method)})`,
        customerId: p.customerId,
        entryId: p.entryId,
        before: { balancePaise: p.balanceBeforePaise },
        after: { balancePaise: p.balanceBeforePaise - p.amountPaise, amountPaise: p.amountPaise, method: p.method },
      };
    }
    case 'balance.adjust': {
      const p = op.payload;
      return {
        ...base,
        category: 'adjustment',
        summary: `Balance set to ${formatPaise(p.targetBalancePaise)} (was ${formatPaise(p.expectedBalancePaise)}): ${p.reason}`,
        customerId: p.customerId,
        entryId: p.entryId,
        before: { balancePaise: p.expectedBalancePaise },
        after: { balancePaise: p.targetBalancePaise, deltaPaise: p.deltaPaise, reason: p.reason },
      };
    }
    case 'entry.void': {
      const p = op.payload;
      const kind = kindOf(p.targetEntryId);
      return {
        ...base,
        category: kind ? CATEGORY_OF_KIND[kind] : 'sale',
        summary: `${kind ? KIND_WORD[kind] : 'Entry'} voided: ${p.reason}`,
        customerId: p.customerId,
        entryId: p.targetEntryId,
        after: { reason: p.reason },
      };
    }
    case 'entry.correct': {
      const p = op.payload;
      const r = p.replacement;
      const amount = r.kind === 'sale' ? r.totalPaise : r.amountPaise;
      return {
        ...base,
        category: CATEGORY_OF_KIND[r.kind],
        summary: `${KIND_WORD[r.kind]} corrected to ${formatPaise(amount)}: ${p.reason}`,
        customerId: p.customerId,
        entryId: r.entryId,
        before: { entryId: p.targetEntryId },
        after: { entryId: r.entryId, amountPaise: amount, reason: p.reason },
      };
    }
    case 'stock.adjust': {
      const p = op.payload;
      return {
        ...base,
        category: 'stock',
        summary: `Stock ${qtyText(p.deltaMilli)} (${p.reason})`,
        productId: p.productId,
        before: p.expectedStockMilli === null ? null : { stockMilli: p.expectedStockMilli },
        after: { deltaMilli: p.deltaMilli, reason: p.reason, note: p.note },
      };
    }
    case 'conflict.resolve': {
      const p = op.payload;
      const summary = p.action === 'accept' ? 'Conflict resolved: kept as is' : p.action === 'apply_alternative' ? 'Conflict resolved: other option applied' : 'Conflict dismissed';
      return { ...base, category: 'conflict', summary, after: { conflictId: p.conflictId, action: p.action } };
    }
    case 'settings.update':
      return { ...base, category: 'settings', summary: `Settings updated: ${fields(op.payload.set)}`, before: { ...op.payload.prev }, after: { ...op.payload.set } };
  }
}

/** One-line text for an entry row: "Rice 5 kg", "Rice + 2 more", "Cash payment", "Balance adjustment: reason". */
export function entrySummary(e: {
  kind: EntryKind;
  method: PayMethod | null;
  reason: string | null;
  itemCount: number;
  firstLine: { name: string; qtyMilli: number; unit: Unit } | null;
}): string {
  if (e.kind === 'sale') {
    if (!e.firstLine) return items(e.itemCount);
    if (e.itemCount <= 1) return `${e.firstLine.name} ${formatQty(e.firstLine.qtyMilli, e.firstLine.unit)}`;
    return `${e.firstLine.name} + ${e.itemCount - 1} more`;
  }
  if (e.kind === 'payment') return e.method === 'upi' ? 'UPI payment' : e.method === 'cash' ? 'Cash payment' : 'Payment';
  return e.reason ? `Balance adjustment: ${e.reason}` : 'Balance adjustment';
}
