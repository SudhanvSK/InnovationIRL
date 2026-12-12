import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { foldShop, PullResponse, stateChecksum, uuidv7, type ConsoleEvent, type Op, type SeqOp } from '@khata/core';
import type { ServerDb } from '../db/db';
import { getServerEpoch } from '../db/schema';
import { publish } from '../events';
import { handlePull } from './pull';
import { processOps } from './push';
import { addDevice, addShop, opMaker, testDb, T0 } from './testkit';

vi.mock('../events', () => ({ publish: vi.fn() }));

const S = 'shop-1';
const A = 'da00000001';
const B = 'db00000001';
const authB = { deviceId: B, shopId: S };
let db: ServerDb;

beforeEach(() => {
  db = testDb();
  addShop(db, S, 'T1');
  addDevice(db, S, A, 'Counter A', { createdAt: T0 });
  addDevice(db, S, B, 'Counter B', { createdAt: T0 + 1 });
  vi.mocked(publish).mockClear();
});

afterEach(() => {
  db.close();
});

/** 25 valid ops of device A: a customer, a product, then 23 sales and payments. */
function seedOps(): Op[] {
  const a = opMaker(A);
  const c = a.customer('Ravi');
  const p = a.product();
  const ops: Op[] = [c, p];
  for (let i = 0; i < 23; i++) ops.push(i % 3 === 2 ? a.payment(c.payload.customerId, 1000 + i) : a.sale(c.payload.customerId, p.payload.productId, 1000 * (1 + (i % 4))));
  return ops;
}

function pull(query: { after?: unknown; limit?: unknown }, auth = authB): PullResponse {
  const out = handlePull(db, auth, query);
  expect(out.status).toBe(200);
  return PullResponse.parse(out.json);
}

function pullAll(limit: number): PullResponse[] {
  const pages: PullResponse[] = [];
  let after = 0;
  for (;;) {
    const page = pull({ after: String(after), limit: String(limit) });
    pages.push(page);
    after = page.nextAfter;
    if (!page.hasMore) return pages;
  }
}

const asSeqOps = (pages: PullResponse[]): SeqOp[] => pages.flatMap((p) => p.ops.map((s) => ({ ...s.op, serverSeq: s.serverSeq }) as SeqOp));

describe('handlePull', () => {
  it('pages through the log with cursors; only the last page carries the checksum, equal to the fold of the pulled ops', () => {
    const ops = seedOps();
    processOps(db, S, A, ops, uuidv7(T0));
    const pages = pullAll(10);
    expect(pages.map((p) => p.ops.length)).toEqual([10, 10, 5]);
    expect(pages.map((p) => p.nextAfter)).toEqual([10, 20, 25]);
    expect(pages.map((p) => p.hasMore)).toEqual([true, true, false]);
    expect(pages[0]!.checksum).toBeNull();
    expect(pages[1]!.checksum).toBeNull();
    const pulled = asSeqOps(pages);
    expect(pulled.map((o) => o.serverSeq)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));
    expect(pages.flatMap((p) => p.ops.map((s) => s.op))).toEqual(ops);
    expect(pages[2]!.checksum).toEqual({ atSeq: 25, value: stateChecksum(foldShop(pulled)) });
    expect(pages[2]!.serverEpoch).toBe(getServerEpoch(db));
  });

  it('a page that ends exactly at the last op has hasMore false and the checksum', () => {
    processOps(db, S, A, seedOps().slice(0, 20), uuidv7(T0));
    const pages = pullAll(10);
    expect(pages.map((p) => [p.ops.length, p.hasMore, p.checksum?.atSeq ?? null])).toEqual([
      [10, true, null],
      [10, false, 20],
    ]);
    const again = pull({ after: '20', limit: '10' });
    expect(again).toMatchObject({ ops: [], nextAfter: 20, hasMore: false, checksum: { atSeq: 20 } });
  });

  it('an empty shop returns the checksum of the empty state at seq 0', () => {
    const page = pull({});
    expect(page).toMatchObject({ ops: [], nextAfter: 0, hasMore: false, checksum: { atSeq: 0, value: stateChecksum(foldShop([])) } });
  });

  it('defaults to after 0 and limit 500, caps limit at 1000, rejects malformed values', () => {
    processOps(db, S, A, seedOps(), uuidv7(T0));
    expect(pull({}).ops).toHaveLength(25);
    expect(pull({ limit: '5000' }).ops).toHaveLength(25);
    for (const q of [{ after: 'abc' }, { after: '-1' }, { after: '1.5' }, { limit: '0' }, { limit: 'x' }, { after: ['1', '2'] }]) {
      const out = handlePull(db, authB, q);
      expect(out.status).toBe(400);
      expect(out.json).toMatchObject({ error: { code: 'BAD_REQUEST' } });
    }
  });

  it('returns only my shop, with seq gaps from other shops, and every device of my shop', () => {
    const S2 = 'shop-2';
    const X = 'dx00000001';
    addShop(db, S2, 'T2');
    addDevice(db, S2, X, 'Other shop');
    addDevice(db, S, 'dr00000001', 'Old phone', { revoked: true, createdAt: T0 + 2 });
    const a = opMaker(A);
    const x = opMaker(X);
    processOps(db, S, A, [a.customer()], uuidv7(T0)); // seq 1
    processOps(db, S2, X, [x.customer()], uuidv7(T0)); // seq 2
    processOps(db, S, A, [a.product()], uuidv7(T0)); // seq 3
    const page = pull({});
    expect(page.ops.map((o) => o.serverSeq)).toEqual([1, 3]);
    expect(page.nextAfter).toBe(3);
    expect(page.checksum?.atSeq).toBe(3);
    expect(page.devices).toEqual([
      { id: A, name: 'Counter A', isSimulator: false },
      { id: B, name: 'Counter B', isSimulator: false },
      { id: 'dr00000001', name: 'Old phone', isSimulator: false },
    ]);
  });

  it('publishes a pull event', () => {
    processOps(db, S, A, seedOps().slice(0, 3), uuidv7(T0));
    vi.mocked(publish).mockClear();
    pull({ after: '1' });
    const evs = vi.mocked(publish).mock.calls.map((c) => c[0] as ConsoleEvent);
    expect(evs).toEqual([{ kind: 'pull', shopId: S, deviceId: B, after: 1, count: 2, at: expect.any(Number) }]);
  });
});
