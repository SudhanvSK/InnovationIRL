// Console summaries (plan.md 8.3): masked by construction. They carry amounts, counts, methods and field names only,
// never customer names, phones, notes or reasons.
import { formatPaise, type ConflictKind, type Op } from '@khata/core';

const fields = (set: object) => Object.keys(set).sort().join(', ');
const qty = (milli: number) => `${milli > 0 ? '+' : ''}${milli / 1000}`;

export function opSummary(op: Op): string {
  switch (op.type) {
    case 'customer.create':
      return 'New customer';
    case 'customer.update':
      return `Customer edit: ${fields(op.payload.set)}`;
    case 'customer.merge':
      return 'Customers merged';
    case 'product.create':
      return `New product, ${formatPaise(op.payload.pricePaise)} per ${op.payload.unit}`;
    case 'product.update':
      return `Product edit: ${fields(op.payload.set)}`;
    case 'sale.create': {
      const n = op.payload.lines.length;
      return `Sale ${formatPaise(op.payload.totalPaise)}, ${n} item${n === 1 ? '' : 's'}`;
    }
    case 'payment.create':
      return `Payment ${formatPaise(op.payload.amountPaise)} (${op.payload.method})`;
    case 'balance.adjust':
      return `Balance adjusted by ${op.payload.deltaPaise > 0 ? '+' : ''}${formatPaise(op.payload.deltaPaise)}`;
    case 'entry.void':
      return 'Entry voided';
    case 'entry.correct':
      return `Entry corrected (${op.payload.replacement.kind})`;
    case 'stock.adjust':
      return `Stock ${op.payload.reason} ${qty(op.payload.deltaMilli)}`;
    case 'conflict.resolve':
      return `Conflict resolved (${op.payload.action})`;
    case 'settings.update':
      return `Settings edit: ${fields(op.payload.set)}`;
  }
}

const CONFLICT_TEXT: Record<ConflictKind, string> = {
  field: 'Same field changed on two counters',
  stale_adjustment: 'Balance adjusted without seeing newer entries',
  void_vs_correct: 'Entry voided on one counter and corrected on another',
  competing_correction: 'Entry corrected on two counters',
  duplicate_payment: 'Same payment recorded twice',
  duplicate_customer: 'Same customer added on two counters',
  oversell: 'Stock went below zero',
  archived_with_balance: 'Archived customer still has a balance',
};

export function conflictSummary(kind: ConflictKind): string {
  return CONFLICT_TEXT[kind];
}
