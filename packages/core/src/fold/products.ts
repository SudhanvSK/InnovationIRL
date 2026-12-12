// Products: profile LWW with field conflicts, stock as a sum, oversell detection (plan.md 7.2, scenario 3).
import type { SeqOp } from '../model/ops';
import { canonicalOps, compareCanonical, compareStr, writeFields, writerOf, type FieldRegisters } from './canonical';
import { addConflict, conflictId, makeConflict, versionOf } from './conflicts';
import type { ConflictRecord, EntryState, ProductState } from './types';

/** One line of an ACTIVE sale entry, with the ordering key of the op that created the entry. */
export type SaleLineRef = { entryId: string; productId: string; opId: string; hlc: string; deviceId: string; wallTime: number; lineNo: number; qtyMilli: number };

export type ProductResult = { product: ProductState | null; conflicts: ConflictRecord[] };

/** Active sale lines grouped by product id (input for foldProduct). */
export function activeSaleLines(entries: Iterable<EntryState>): Map<string, SaleLineRef[]> {
  const out = new Map<string, SaleLineRef[]>();
  for (const e of entries) {
    if (e.kind !== 'sale' || e.status !== 'active') continue;
    e.lines.forEach((l, lineNo) => {
      const ref: SaleLineRef = { entryId: e.id, productId: l.productId, opId: e.opId, hlc: e.hlc, deviceId: e.deviceId, wallTime: e.wallTime, lineNo, qtyMilli: l.qtyMilli };
      const list = out.get(l.productId);
      if (list) list.push(ref);
      else out.set(l.productId, [ref]);
    });
  }
  return out;
}

/** Product id an op belongs to (product.create, product.update, stock.adjust), else null. */
export function productIdOf(op: SeqOp): string | null {
  switch (op.type) {
    case 'product.create':
    case 'product.update':
    case 'stock.adjust':
      return op.payload.productId;
    default:
      return null;
  }
}

type StockEvent = { hlc: string; opId: string; lineNo: number; delta: number; sale: SaleLineRef | null };

/**
 * Fold ONE product: product.create (first wins; openingStockMilli is the 'opening' move), product.update
 * (per-field LWW, conflict field:product:<id>:<field>:<loserOpId>), stock.adjust (first op per moveId counts),
 * and the lines of active sale entries for this product.
 * stock = opening + adjustments - active sale lines. Oversell: replaying stock events in canonical order, a sale line
 * that takes the running stock from >= 0 to < 0 raises oversell:<productId>:<entryId>.
 */
export function foldProduct(productOps: readonly SeqOp[], saleLines: readonly SaleLineRef[]): ProductResult {
  let product: ProductState | null = null;
  const regs: FieldRegisters = new Map();
  const conflicts = new Map<string, ConflictRecord>();
  const events: StockEvent[] = [];
  const moves = new Set<string>();

  for (const op of canonicalOps(productOps)) {
    if (op.type === 'product.create') {
      if (product) continue;
      const p = op.payload;
      product = {
        id: p.productId,
        name: p.name,
        unit: p.unit,
        pricePaise: p.pricePaise,
        lowStockMilli: p.lowStockMilli,
        category: p.category,
        archived: false,
        stockMilli: 0,
        soldCount: 0,
        createdHlc: op.hlc,
        createdAt: op.wallTime,
        updatedHlc: op.hlc,
      };
      for (const [k, v] of [
        ['name', p.name],
        ['unit', p.unit],
        ['pricePaise', p.pricePaise],
        ['lowStockMilli', p.lowStockMilli],
        ['category', p.category],
        ['archived', false],
      ] as const)
        regs.set(k, writerOf(op, v));
      events.push({ hlc: op.hlc, opId: op.opId, lineNo: -1, delta: p.openingStockMilli, sale: null });
    } else if (op.type === 'product.update') {
      if (!product) continue;
      const pr: ProductState = product;
      writeFields(regs, op, op.payload.set, (field, winner, loser) =>
        addConflict(
          conflicts,
          makeConflict(conflictId.field('product', pr.id, field, loser.opId), 'field', { productId: pr.id }, winner.hlc, {
            entity: 'product',
            entityId: pr.id,
            field,
            winner: { ...versionOf(winner), value: winner.value },
            loser: { ...versionOf(loser), value: loser.value },
          }),
        ),
      );
      const s = op.payload.set;
      if (s.name !== undefined) pr.name = s.name;
      if (s.unit !== undefined) pr.unit = s.unit;
      if (s.pricePaise !== undefined) pr.pricePaise = s.pricePaise;
      if (s.lowStockMilli !== undefined) pr.lowStockMilli = s.lowStockMilli;
      if (s.category !== undefined) pr.category = s.category;
      if (s.archived !== undefined) pr.archived = s.archived;
      pr.updatedHlc = op.hlc;
    } else if (op.type === 'stock.adjust') {
      if (moves.has(op.payload.moveId)) continue;
      moves.add(op.payload.moveId);
      events.push({ hlc: op.hlc, opId: op.opId, lineNo: -1, delta: op.payload.deltaMilli, sale: null });
    }
  }
  if (!product) return { product: null, conflicts: [] };

  for (const l of saleLines) events.push({ hlc: l.hlc, opId: l.opId, lineNo: l.lineNo, delta: -l.qtyMilli, sale: l });
  events.sort((a, b) => compareCanonical(a, b) || a.lineNo - b.lineNo);

  let stock = 0;
  const crossings: { sale: SaleLineRef; before: number; after: number }[] = [];
  for (const ev of events) {
    const before = stock;
    stock += ev.delta;
    if (ev.sale && before >= 0 && stock < 0) crossings.push({ sale: ev.sale, before, after: stock });
  }
  for (const c of crossings) {
    addConflict(
      conflicts,
      makeConflict(conflictId.oversell(product.id, c.sale.entryId), 'oversell', { productId: product.id }, c.sale.hlc, {
        productId: product.id,
        entryId: c.sale.entryId,
        unit: product.unit,
        sale: { opId: c.sale.opId, deviceId: c.sale.deviceId, hlc: c.sale.hlc, wallTime: c.sale.wallTime },
        qtyMilli: c.sale.qtyMilli,
        stockBeforeMilli: c.before,
        stockAfterMilli: c.after,
        stockNowMilli: stock,
      }),
    );
  }
  product.stockMilli = stock;
  product.soldCount = saleLines.length;
  return { product, conflicts: [...conflicts.values()].sort((a, b) => compareStr(a.id, b.id)) };
}
