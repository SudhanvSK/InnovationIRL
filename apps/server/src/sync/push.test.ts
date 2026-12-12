import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PushResponse, uuidv7, type ConsoleEvent } from '@khata/core';
import type { ServerDb } from '../db/db';
import { publish } from '../events';
import { handlePush, processOps, pushFaults, type HandlerResult } from './push';
import { getShopState } from './shopState';
import { addDevice, addShop, countRows, opMaker, testDb, T0 } from './testkit';

// The event bus belongs to Track B; the tests only need to see what push publishes.
vi.mock('../events', () => ({ publish: vi.fn() }));

const S = 'shop-1';
const A = 'da00000001';
const B = 'db00000001';
const authA = { deviceId: A, shopId: S };
const authB = { deviceId: B, shopId: S };
let db: ServerDb;

beforeEach(() => {
  db = testDb();
  addShop(db, S, 'T1');
  addDevice(db, S, A, 'Counter A');
  addDevice(db, S, B, 'Counter B');
  vi.mocked(publish).mockClear();
});

afterEach(() => {
  pushFaults.beforeInsert = null;
  vi.restoreAllMocks();
  db.close();
});

const body = (deviceId: string, ops: unknown[], batchId = uuidv7(Date.now())) => ({ batchId, deviceId, sentAt: Date.now(), ops });

function ok(out: HandlerResult): PushResponse {
  expect(out.status).toBe(200);
  return PushResponse.parse(out.json);
}

const events = () => vi.mocked(publish).mock.calls.map((c) => c[0] as ConsoleEvent);
const receipt = (opId: string) =>
  db.get<{ status: string; seen_count: number; error_code: string | null }>('SELECT status, seen_count, error_code FROM op_receipts WHERE op_id = ?', [opId]);

describe('handlePush', () => {
  it('applies valid ops in array order with increasing server seqs', () => {
    const a = opMaker(A);
    const c = a.customer('Ravi');
    const p = a.product();
    const s = a.sale(c.payload.customerId, p.payload.productId);
    const res = ok(handlePush(db, authA, body(A, [c, p, s])));
    expect(res.replayed).toBe(false);
    expect(res.results).toEqual([
      { opId: c.opId, status: 'applied', serverSeq: 1, error: null },
      { opId: p.opId, status: 'applied', serverSeq: 2, error: null },
      { opId: s.opId, status: 'applied', serverSeq: 3, error: null },
    ]);
    expect([countRows(db, 'ops'), countRows(db, 'op_receipts'), countRows(db, 'batches')]).toEqual([3, 3, 1]);
  });

  it('stores the validated copy: names trimmed, unknown keys dropped', () => {
    const c = opMaker(A).customer('  Ravi Kumar  ');
    const raw = { ...c, extra: 1, payload: { ...c.payload, secret: 'x' } };
    ok(handlePush(db, authA, body(A, [raw])));
    const row = db.get<{ payload: string }>('SELECT payload FROM ops');
    expect(JSON.parse(row!.payload)).toEqual({ ...c.payload, name: 'Ravi Kumar' });
  });

  it('same batch twice: the stored response with replayed true, nothing written', () => {
    const a = opMaker(A);
    const c = a.customer();
    const p = a.product();
    const first = body(A, [c, p]);
    const r1 = ok(handlePush(db, authA, first));
    const before = [countRows(db, 'ops'), countRows(db, 'op_receipts'), countRows(db, 'batches')];
    const r2 = ok(handlePush(db, authA, { ...structuredClone(first), sentAt: first.sentAt + 5000 }));
    expect(r2.replayed).toBe(true);
    expect(r2.batchId).toBe(r1.batchId);
    expect(r2.results).toEqual(r1.results);
    expect([countRows(db, 'ops'), countRows(db, 'op_receipts'), countRows(db, 'batches')]).toEqual(before);
    expect(db.get<{ replay_count: number }>('SELECT replay_count FROM batches')?.replay_count).toBe(1);
    expect(receipt(c.opId)?.seen_count).toBe(1);
    const batch = events().filter((e) => e.kind === 'batch');
    expect(batch.at(-1)).toMatchObject({ replayed: true, applied: 0, duplicates: 2, rejected: 0 });
  });

  it('old ops in a new batch are duplicates with their original seqs', () => {
    const a = opMaker(A);
    const c = a.customer();
    const p = a.product();
    const s = a.sale(c.payload.customerId, p.payload.productId);
    ok(handlePush(db, authA, body(A, [c, p])));
    const res = ok(handlePush(db, authA, body(A, [c, p, s])));
    expect(res.replayed).toBe(false);
    expect(res.results).toEqual([
      { opId: c.opId, status: 'duplicate', serverSeq: 1, error: null },
      { opId: p.opId, status: 'duplicate', serverSeq: 2, error: null },
      { opId: s.opId, status: 'applied', serverSeq: 3, error: null },
    ]);
    expect(receipt(c.opId)?.seen_count).toBe(2);
    expect(countRows(db, 'ops')).toBe(3);
  });

  it('same batch id with a different body is processed op by op', () => {
    const a = opMaker(A);
    const c = a.customer();
    const p = a.product();
    const batchId = uuidv7(T0);
    ok(handlePush(db, authA, body(A, [c], batchId)));
    const res = ok(handlePush(db, authA, body(A, [c, p], batchId)));
    expect(res.replayed).toBe(false);
    expect(res.results.map((r) => r.status)).toEqual(['duplicate', 'applied']);
    expect(countRows(db, 'batches')).toBe(1);
  });

  it('a malformed op in the middle is rejected, the others apply, and a resend gets the same rejection', () => {
    const a = opMaker(A);
    const c1 = a.customer();
    const c2 = a.customer();
    const p = a.product();
    const bad = { ...c2, payload: { ...c2.payload, name: '' } };
    const res = ok(handlePush(db, authA, body(A, [c1, bad, 42, p])));
    expect(res.results.map((r) => [r.status, r.serverSeq, r.error?.code ?? null])).toEqual([
      ['applied', 1, null],
      ['rejected', null, 'INVALID_SCHEMA'],
      ['rejected', null, 'INVALID_SCHEMA'],
      ['applied', 2, null],
    ]);
    expect(res.results[1]!.opId).toBe(c2.opId);
    expect(res.results[2]!.opId).toBe(''); // no opId to key a receipt: nothing stored
    expect(countRows(db, 'op_receipts')).toBe(3);
    const again = ok(handlePush(db, authA, body(A, [bad])));
    expect(again.results[0]).toEqual(res.results[1]);
    expect(receipt(c2.opId)).toEqual({ status: 'rejected', seen_count: 2, error_code: 'INVALID_SCHEMA' });
  });

  it('an op that references a rejected create is rejected UNKNOWN_REFERENCE', () => {
    const a = opMaker(A);
    const p = a.product();
    const badCustomer = a.customer('Ravi', '12345');
    const sale = a.sale(badCustomer.payload.customerId, p.payload.productId);
    const res = ok(handlePush(db, authA, body(A, [p, badCustomer, sale])));
    expect(res.results.map((r) => r.error?.code ?? r.status)).toEqual(['applied', 'INVALID_SCHEMA', 'UNKNOWN_REFERENCE']);
  });

  it('an op authored by another device is rejected WRONG_DEVICE', () => {
    const fromB = opMaker(B).customer();
    const res = ok(handlePush(db, authA, body(A, [fromB])));
    expect(res.results[0]).toMatchObject({ opId: fromB.opId, status: 'rejected', error: { code: 'WRONG_DEVICE' } });
    expect(countRows(db, 'ops')).toBe(0);
  });

  it('knownSeq ahead of the server is rejected INVALID_VALUE', () => {
    const a = opMaker(A);
    a.setKnownSeq(5);
    const res = ok(handlePush(db, authA, body(A, [a.customer()])));
    expect(res.results[0]?.error?.code).toBe('INVALID_VALUE');
  });

  it('answers 400 for a bad envelope or another device id', () => {
    const c = opMaker(A).customer();
    const many = Array.from({ length: 201 }, () => c);
    for (const bad of [null, {}, body(A, []), body(A, many), { ...body(A, [c]), batchId: 'nope' }, body(B, [c])]) {
      const out = handlePush(db, authA, bad);
      expect(out.status).toBe(400);
      expect(out.json).toMatchObject({ error: { code: 'BAD_REQUEST' } });
    }
    expect(countRows(db, 'op_receipts')).toBe(0);
  });

  it('a crash mid-batch answers 500, keeps the ops before it, and the retry applies the rest', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const a = opMaker(A);
    const c = a.customer();
    const p = a.product();
    const s = a.sale(c.payload.customerId, p.payload.productId);
    const pay = a.payment(c.payload.customerId, 2000);
    pushFaults.beforeInsert = (op) => {
      if (op.opId === s.opId) throw new Error('disk on fire');
    };
    const req = body(A, [c, p, s, pay]);
    const out = handlePush(db, authA, req);
    expect(out.status).toBe(500);
    expect(out.json).toMatchObject({ error: { code: 'INTERNAL' } });
    expect([countRows(db, 'ops'), countRows(db, 'op_receipts'), countRows(db, 'batches')]).toEqual([2, 2, 0]);

    pushFaults.beforeInsert = null;
    const retry = ok(handlePush(db, authA, req));
    expect(retry.results.map((r) => [r.status, r.serverSeq])).toEqual([
      ['duplicate', 1],
      ['duplicate', 2],
      ['applied', 3],
      ['applied', 4],
    ]);
    expect(getShopState(db, S).maxSeq).toBe(4);
  });

  it('publishes masked op events, new conflicts, the checksum and a batch event', () => {
    const a = opMaker(A);
    const b = opMaker(B);
    const c = a.customer('Ravi Kumar', '9000000001');
    ok(handlePush(db, authA, body(A, [c])));
    a.setKnownSeq(1);
    b.setKnownSeq(1);
    const id = c.payload.customerId;
    ok(handlePush(db, authA, body(A, [a.editPhone(id, '9000000002', '9000000001')])));
    vi.mocked(publish).mockClear();
    const eb = b.editPhone(id, '9000000003', '9000000001'); // concurrent with A's edit, lower HLC: loses
    ok(handlePush(db, authB, body(B, [eb])));

    const evs = events();
    expect(evs.map((e) => e.kind)).toEqual(['op', 'conflict', 'checksum', 'batch']);
    expect(evs[0]).toMatchObject({ kind: 'op', deviceId: B, opId: eb.opId, type: 'customer.update', status: 'applied', serverSeq: 3, summary: 'Customer edit: phone' });
    expect(evs[1]).toMatchObject({ kind: 'conflict', conflictKind: 'field', conflictId: `field:customer:${id}:phone:${eb.opId}` });
    const f = getShopState(db, S).fold();
    expect(evs[2]).toMatchObject({ kind: 'checksum', atSeq: 3, value: f.checksum });
    expect(evs[3]).toMatchObject({ kind: 'batch', deviceName: 'Counter B', opCount: 1, applied: 1, duplicates: 0, rejected: 0, replayed: false });
    const text = JSON.stringify(evs);
    for (const secret of ['Ravi', '9000000001', '9000000002', '9000000003']) expect(text).not.toContain(secret);
  });
});

describe('processOps', () => {
  it('applies ops without storing a batch', () => {
    const a = opMaker(A);
    const results = processOps(db, S, A, [a.customer(), a.product()], uuidv7(T0));
    expect(results.map((r) => r.status)).toEqual(['applied', 'applied']);
    expect([countRows(db, 'ops'), countRows(db, 'op_receipts'), countRows(db, 'batches')]).toEqual([2, 2, 0]);
  });
});
