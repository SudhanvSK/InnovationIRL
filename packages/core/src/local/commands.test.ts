// A3 command tests: one-device rules (walk-in, errors, void and correct) and each conflict kind made on purpose by two
// offline phones, then resolved with "apply_alternative" and synced. Every test ends with both phones' integrity at zero.
import { afterEach, describe, expect, it } from 'vitest';
import { createTestDb } from '../testing';
import { foldShop } from '../fold/foldShop';
import { stateChecksum } from '../fold/checksum';
import { WALKIN_CUSTOMER_ID } from '../model/primitives';
import type { Result } from '../model/errors';
import type { ConflictKind } from '../model/views';
import { createLocalEngine, type LocalEngine } from './engine';
import { projectionChecksum } from './integrity';
import { MemoryServer, pullAll, pushAll } from './testkit';
import type { SqlDb } from './sqlDb';

const T0 = Date.UTC(2026, 11, 12, 4, 30);
const open: (SqlDb & { close(): void })[] = [];
afterEach(() => {
  for (const db of open.splice(0)) db.close();
});

function phones() {
  let t = T0;
  const server = new MemoryServer(() => t);
  const make = (i: number) => {
    const db = createTestDb();
    open.push(db);
    return createLocalEngine({ db, deviceId: `d00000000${i}`, deviceName: `Phone ${i}`, now: () => t });
  };
  const a = make(1);
  const b = make(2);
  const step = () => (t += 60_000);
  /** Both phones push, then both pull: everyone has everything. */
  const sync = () => {
    for (const e of [a, b]) pushAll(e, server);
    for (const e of [a, b]) pullAll(e, server);
  };
  return { a, b, server, step, sync };
}

function ok<T>(r: Result<T>): T {
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r.value;
}

function code<T>(r: Result<T>): string {
  return r.ok ? 'OK' : r.error.code;
}

function expectClean(...engines: LocalEngine[]): void {
  for (const e of engines) expect(e.integrity().mismatches, e.deviceName).toEqual([]);
}

function expectSameEverywhere(server: MemoryServer, ...engines: LocalEngine[]): void {
  const expected = stateChecksum(foldShop(server.seqOps()));
  for (const e of engines) {
    expect(e.checksum()).toBe(expected);
    expect(projectionChecksum(e.db)).toBe(expected);
  }
}

const balance = (e: LocalEngine, id: string) => e.q.customer(id)?.balancePaise;
const openOf = (e: LocalEngine, kind: ConflictKind) => e.q.conflicts('open').filter((c) => c.kind === kind);

function shop(e: LocalEngine) {
  const ramesh = ok(e.cmd.createCustomer({ name: 'Ramesh Kumar', phone: '9000000001' })).customerId;
  const lakshmi = ok(e.cmd.createCustomer({ name: 'Lakshmi Devi', phone: '9000000002' })).customerId;
  const rice = ok(e.cmd.createProduct({ name: 'Rice', unit: 'kg', pricePaise: 6000, lowStockMilli: 2000, openingStockMilli: 5000 })).productId;
  const soap = ok(e.cmd.createProduct({ name: 'Soap', unit: 'pcs', pricePaise: 4000, lowStockMilli: 2000, openingStockMilli: 50_000 })).productId;
  return { ramesh, lakshmi, rice, soap };
}

describe('commands on one phone', () => {
  it('a walk-in sale is paid at once, so walk-in owes nothing', () => {
    const { a } = phones();
    const s = shop(a);
    const { entryId } = ok(a.cmd.recordSale({ customerId: WALKIN_CUSTOMER_ID, lines: [{ productId: s.soap, qtyMilli: 2000, unitPricePaise: 4000 }] }));
    expect(balance(a, WALKIN_CUSTOMER_ID)).toBe(0);
    expect(a.q.entry(entryId)?.amountPaise).toBe(8000);
    const kinds = a.q.customerEntries(WALKIN_CUSTOMER_ID).map((x) => x.kind).sort();
    expect(kinds).toEqual(['payment', 'sale']);
    expect(a.q.dashboard()).toMatchObject({ cashSalesPaise: 8000, creditSalesPaise: 0, collectedPaise: 0, receivablePaise: 0 });
    expect(a.q.product(s.soap)?.stockMilli).toBe(48_000);
    expectClean(a);
  });

  it('paid now lowers what the customer owes', () => {
    const { a } = phones();
    const s = shop(a);
    ok(a.cmd.recordSale({ customerId: s.ramesh, lines: [{ productId: s.rice, qtyMilli: 2000, unitPricePaise: 6000 }], paidNowPaise: 5000, paidMethod: 'upi' }));
    expect(balance(a, s.ramesh)).toBe(7000);
    expect(a.q.dashboard()).toMatchObject({ creditSalesPaise: 12_000, collectedPaise: 5000, receivablePaise: 7000 });
    expectClean(a);
  });

  it('returns error codes and writes nothing on failure', () => {
    const { a } = phones();
    const s = shop(a);
    const before = a.exportOps().length;
    expect(code(a.cmd.recordSale({ customerId: 'nobody', lines: [{ productId: s.rice, qtyMilli: 1000, unitPricePaise: 6000 }] }))).toBe('NOT_FOUND');
    const empty = a.cmd.recordSale({ customerId: s.ramesh, lines: [] });
    expect(code(empty)).toBe('VALIDATION');
    expect(code(a.cmd.recordPayment({ customerId: WALKIN_CUSTOMER_ID, amountPaise: 100, method: 'cash' }))).toBe('NOT_ALLOWED');
    expect(code(a.cmd.adjustBalance({ customerId: s.ramesh, targetBalancePaise: 0, reason: 'no change' }))).toBe('VALIDATION');
    expect(a.exportOps().length).toBe(before);

    ok(a.cmd.recordSale({ customerId: s.ramesh, lines: [{ productId: s.rice, qtyMilli: 1000, unitPricePaise: 6000 }] }));
    expect(code(a.cmd.setCustomerArchived(s.ramesh, true))).toBe('HAS_BALANCE');
    ok(a.cmd.setCustomerArchived(s.lakshmi, true));
    expect(code(a.cmd.recordSale({ customerId: s.lakshmi, lines: [{ productId: s.rice, qtyMilli: 1000, unitPricePaise: 6000 }] }))).toBe('ARCHIVED');
    expectClean(a);
  });

  it('voids and corrects entries, and a voided walk-in sale takes its payment with it', () => {
    const { a, step } = phones();
    const s = shop(a);
    step();
    const sale = ok(a.cmd.recordSale({ customerId: s.ramesh, lines: [{ productId: s.rice, qtyMilli: 2000, unitPricePaise: 6000 }] })).entryId;
    const fixed = ok(a.cmd.correctEntry({ entryId: sale, reason: 'Wrong qty', sale: { lines: [{ productId: s.rice, qtyMilli: 1000, unitPricePaise: 6000 }] } })).newEntryId;
    expect(balance(a, s.ramesh)).toBe(6000);
    expect(a.q.product(s.rice)?.stockMilli).toBe(4000);
    expect(code(a.cmd.voidEntry({ entryId: sale, reason: 'again' }))).toBe('NOT_ALLOWED');
    ok(a.cmd.voidEntry({ entryId: fixed, reason: 'Mistake' }));
    expect(balance(a, s.ramesh)).toBe(0);
    expect(a.q.product(s.rice)?.stockMilli).toBe(5000);

    step();
    const cash = ok(a.cmd.recordSale({ customerId: WALKIN_CUSTOMER_ID, lines: [{ productId: s.soap, qtyMilli: 1000, unitPricePaise: 4000 }] })).entryId;
    ok(a.cmd.voidEntry({ entryId: cash, reason: 'Mistake' }));
    expect(a.q.customerEntries(WALKIN_CUSTOMER_ID).every((x) => x.status === 'voided')).toBe(true);
    expect(balance(a, WALKIN_CUSTOMER_ID)).toBe(0);
    expect(a.q.dashboard().cashSalesPaise).toBe(0);
    expectClean(a);
  });

  it('receivable counts a merged group once, and the statement shows the group', () => {
    const { a, step } = phones();
    const s = shop(a);
    step();
    ok(a.cmd.recordSale({ customerId: s.ramesh, lines: [{ productId: s.rice, qtyMilli: 1000, unitPricePaise: 5000 }] }));
    ok(a.cmd.recordSale({ customerId: s.lakshmi, lines: [{ productId: s.soap, qtyMilli: 1000, unitPricePaise: 3000 }] }));
    expect(a.q.dashboard().receivablePaise).toBe(8000);
    expect(a.q.customerStatement(s.ramesh)?.entries.map((x) => x.amountPaise)).toEqual([5000]);
    const rep = ok(a.cmd.mergeCustomers({ sourceId: s.lakshmi, targetId: s.ramesh })).representativeId;
    const member = rep === s.ramesh ? s.lakshmi : s.ramesh;
    expect(balance(a, rep)).toBe(8000);
    expect(a.q.customer(member)?.mergedIntoId).toBe(rep);
    expect(a.q.dashboard().receivablePaise).toBe(8000);
    expect(a.q.customers().map((c) => c.id)).toEqual([rep]);
    const st = a.q.customerStatement(rep);
    expect(st?.balancePaise).toBe(8000);
    expect(st?.entries.map((x) => x.amountPaise).sort()).toEqual([3000, 5000]);
    expectClean(a);
  });

  it('history has one row per op, and the outbox lists pending ops until they are sent', () => {
    const { a, server } = phones();
    const s = shop(a);
    ok(a.cmd.recordPayment({ customerId: s.ramesh, amountPaise: 1000, method: 'cash' }));
    expect(a.q.audit().length).toBe(a.exportOps().length);
    expect(a.q.outbox().length).toBe(5);
    expect(a.q.dashboard().pendingOpCount).toBe(5);
    pushAll(a, server);
    expect(a.q.outbox().every((o) => o.status !== 'pending')).toBe(true);
    expect(a.q.dashboard().pendingOpCount).toBe(0);
  });
});

describe('conflicts from two offline phones, resolved with apply_alternative', () => {
  function setup() {
    const w = phones();
    const s = shop(w.a);
    w.step();
    w.sync();
    w.step();
    return { ...w, s };
  }

  function resolveAndSync(w: ReturnType<typeof setup>, on: LocalEngine, kind: ConflictKind) {
    const [c] = openOf(on, kind);
    expect(c, `open ${kind}`).toBeDefined();
    w.step();
    ok(on.cmd.resolveConflict({ conflictId: c!.id, action: 'apply_alternative' }));
    w.sync();
    // Resolved, or gone: when the fix removes the cause (payment voided, customers merged, unarchived), the fold no
    // longer detects the conflict at all.
    for (const e of [w.a, w.b]) {
      expect(e.q.conflict(c!.id)?.status ?? 'gone').not.toBe('open');
      expect(e.q.conflicts('open').map((x) => x.id)).not.toContain(c!.id);
    }
    expectClean(w.a, w.b);
    expectSameEverywhere(w.server, w.a, w.b);
    return c!;
  }

  it('field: both rename the customer; the other name can be kept', () => {
    const w = setup();
    ok(w.a.cmd.updateCustomer(w.s.ramesh, { name: 'Ramesh Kumaar' }));
    w.step();
    ok(w.b.cmd.updateCustomer(w.s.ramesh, { name: 'Ramesh Kumar Rao' }));
    w.sync();
    expect(w.a.q.customer(w.s.ramesh)?.name).toBe('Ramesh Kumar Rao');
    resolveAndSync(w, w.a, 'field');
    expect(w.b.q.customer(w.s.ramesh)?.name).toBe('Ramesh Kumaar');
  });

  it('stale_adjustment: a balance set without seeing a payment; the entered balance can be kept', () => {
    const w = setup();
    ok(w.a.cmd.recordSale({ customerId: w.s.ramesh, lines: [{ productId: w.s.soap, qtyMilli: 5000, unitPricePaise: 4000 }] }));
    w.sync();
    w.step();
    ok(w.a.cmd.recordPayment({ customerId: w.s.ramesh, amountPaise: 5000, method: 'cash' }));
    ok(w.b.cmd.adjustBalance({ customerId: w.s.ramesh, targetBalancePaise: 10_000, reason: 'Counted with customer' }));
    w.sync();
    expect(balance(w.a, w.s.ramesh)).toBe(5000);
    // A later sale on the fast write path updates the "balance now" inside the open conflict.
    ok(w.a.cmd.recordSale({ customerId: w.s.ramesh, lines: [{ productId: w.s.soap, qtyMilli: 1000, unitPricePaise: 4000 }] }));
    expectClean(w.a);
    w.sync();
    resolveAndSync(w, w.b, 'stale_adjustment');
    expect(balance(w.a, w.s.ramesh)).toBe(10_000);
  });

  it('void_vs_correct: one voids, one corrects; the correction can be brought back', () => {
    const w = setup();
    const sale = ok(w.a.cmd.recordSale({ customerId: w.s.ramesh, lines: [{ productId: w.s.soap, qtyMilli: 2000, unitPricePaise: 4000 }] })).entryId;
    w.sync();
    w.step();
    ok(w.a.cmd.voidEntry({ entryId: sale, reason: 'Mistake' }));
    ok(w.b.cmd.correctEntry({ entryId: sale, reason: 'Wrong qty', sale: { lines: [{ productId: w.s.soap, qtyMilli: 3000, unitPricePaise: 4000 }] } }));
    w.sync();
    expect(balance(w.a, w.s.ramesh)).toBe(0);
    resolveAndSync(w, w.a, 'void_vs_correct');
    expect(balance(w.b, w.s.ramesh)).toBe(12_000);
  });

  it('competing_correction: both correct one sale; the other correction can win', () => {
    const w = setup();
    const sale = ok(w.a.cmd.recordSale({ customerId: w.s.ramesh, lines: [{ productId: w.s.soap, qtyMilli: 2000, unitPricePaise: 4000 }] })).entryId;
    w.sync();
    w.step();
    ok(w.a.cmd.correctEntry({ entryId: sale, reason: 'Qty', sale: { lines: [{ productId: w.s.soap, qtyMilli: 1000, unitPricePaise: 4000 }] } }));
    w.step();
    ok(w.b.cmd.correctEntry({ entryId: sale, reason: 'Qty', sale: { lines: [{ productId: w.s.soap, qtyMilli: 3000, unitPricePaise: 4000 }] } }));
    w.sync();
    const now = balance(w.a, w.s.ramesh);
    expect([4000, 12_000]).toContain(now);
    resolveAndSync(w, w.a, 'competing_correction');
    expect(balance(w.a, w.s.ramesh)).toBe(now === 4000 ? 12_000 : 4000);
  });

  it('duplicate_payment: both record the same payment; the second is voided', () => {
    const w = setup();
    ok(w.a.cmd.recordSale({ customerId: w.s.ramesh, lines: [{ productId: w.s.soap, qtyMilli: 5000, unitPricePaise: 4000 }] }));
    w.sync();
    w.step();
    ok(w.a.cmd.recordPayment({ customerId: w.s.ramesh, amountPaise: 5000, method: 'cash' }));
    ok(w.b.cmd.recordPayment({ customerId: w.s.ramesh, amountPaise: 5000, method: 'cash' }));
    w.sync();
    expect(balance(w.a, w.s.ramesh)).toBe(10_000);
    resolveAndSync(w, w.b, 'duplicate_payment');
    expect(balance(w.a, w.s.ramesh)).toBe(15_000);
  });

  it('duplicate_customer: both add the same person; they are merged', () => {
    const w = setup();
    const x = ok(w.a.cmd.createCustomer({ name: 'Priya Sharma', phone: '9000000004' })).customerId;
    const y = ok(w.b.cmd.createCustomer({ name: 'Priya Sharma', phone: '9000000004' })).customerId;
    w.sync();
    expect(w.a.q.customers({ search: 'priya' }).length).toBe(2);
    resolveAndSync(w, w.a, 'duplicate_customer');
    const left = w.b.q.customers({ search: 'priya' });
    expect(left.length).toBe(1);
    expect([x, y]).toContain(left[0]!.id);
  });

  it('oversell: two phones sell the last rice; there is no alternative, accept closes it', () => {
    const w = setup();
    ok(w.a.cmd.recordSale({ customerId: w.s.ramesh, lines: [{ productId: w.s.rice, qtyMilli: 4000, unitPricePaise: 6000 }] }));
    ok(w.b.cmd.recordSale({ customerId: w.s.lakshmi, lines: [{ productId: w.s.rice, qtyMilli: 3000, unitPricePaise: 6000 }] }));
    w.sync();
    expect(w.a.q.product(w.s.rice)?.stockMilli).toBe(-2000);
    // A later sale on the fast write path updates "stock now" inside the open conflict.
    ok(w.a.cmd.recordSale({ customerId: WALKIN_CUSTOMER_ID, lines: [{ productId: w.s.rice, qtyMilli: 500, unitPricePaise: 6000 }] }));
    expectClean(w.a);
    const [c] = openOf(w.a, 'oversell');
    expect(c).toBeDefined();
    expect(code(w.a.cmd.resolveConflict({ conflictId: c!.id, action: 'apply_alternative' }))).toBe('VALIDATION');
    ok(w.a.cmd.resolveConflict({ conflictId: c!.id, action: 'accept' }));
    expect(code(w.a.cmd.resolveConflict({ conflictId: c!.id, action: 'dismiss' }))).toBe('NOT_ALLOWED');
    w.sync();
    expect(w.b.q.conflict(c!.id)?.status).toBe('resolved');
    expectClean(w.a, w.b);
    expectSameEverywhere(w.server, w.a, w.b);
  });

  it('archived_with_balance: archived on one phone while a sale lands on the other; it can be unarchived', () => {
    const w = setup();
    ok(w.a.cmd.setCustomerArchived(w.s.lakshmi, true));
    ok(w.b.cmd.recordSale({ customerId: w.s.lakshmi, lines: [{ productId: w.s.soap, qtyMilli: 1000, unitPricePaise: 4000 }] }));
    w.sync();
    expect(w.a.q.customer(w.s.lakshmi)?.archived).toBe(true);
    resolveAndSync(w, w.a, 'archived_with_balance');
    expect(w.b.q.customer(w.s.lakshmi)?.archived).toBe(false);
  });

  it('a lost ack heals: the pull brings the op back and it is marked sent', () => {
    const w = setup();
    ok(w.a.cmd.recordPayment({ customerId: w.s.ramesh, amountPaise: 1000, method: 'upi' }));
    pushAll(w.a, w.server, { dropAck: true });
    expect(w.a.pendingOps(10).length).toBe(1);
    pullAll(w.a, w.server);
    expect(w.a.pendingOps(10)).toEqual([]);
    expectClean(w.a);
    expectSameEverywhere(w.server, w.a);
  });
});
