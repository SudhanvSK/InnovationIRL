import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { foldShop, stateChecksum, StateSummary, uuidv7, WALKIN_CUSTOMER_ID } from '@khata/core';
import { openServerDb, type ServerDb } from '../db/db';
import { handlePush, processOps } from './push';
import { buildStateSummary, getShopState } from './shopState';
import { addDevice, addShop, opMaker, testDb, T0 } from './testkit';

vi.mock('../events', () => ({ publish: vi.fn() }));

const S = 'shop-1';
const A = 'da00000001';
const B = 'db00000001';
let db: ServerDb;

beforeEach(() => {
  db = testDb();
  addShop(db, S, 'T1');
  addDevice(db, S, A, 'Counter A');
  addDevice(db, S, B, 'Counter B');
});

afterEach(() => {
  db.close();
});

describe('getShopState', () => {
  it('a fresh shop has maxSeq 0, empty known sets and the empty-state checksum', () => {
    const rt = getShopState(db, S);
    expect(rt.maxSeq).toBe(0);
    expect(rt.known.customers.size).toBe(0);
    expect(rt.fold()).toMatchObject({ atSeq: 0, checksum: stateChecksum(foldShop([])) });
  });

  it('caches the fold until an op is applied', () => {
    const a = opMaker(A);
    processOps(db, S, A, [a.customer()], uuidv7(T0));
    const rt = getShopState(db, S);
    const f1 = rt.fold();
    expect(getShopState(db, S).fold()).toBe(f1);
    processOps(db, S, A, [a.product()], uuidv7(T0));
    const f2 = rt.fold();
    expect(f2).not.toBe(f1);
    expect(f2.atSeq).toBe(2);
    expect(f2.state.products.size).toBe(1);
  });

  it('rebuilds from the ops table and catches up with ops written by another connection', () => {
    const dir = mkdtempSync(join(tmpdir(), 'khata-a2-'));
    const file = join(dir, 'server.db');
    const one = openServerDb(file);
    const two = openServerDb(file);
    try {
      addShop(one, S, 'T1');
      addDevice(one, S, A, 'Counter A');
      const a = opMaker(A);
      const c = a.customer();
      const p = a.product();
      processOps(one, S, A, [c], uuidv7(T0));
      const rt = getShopState(one, S);
      expect(rt.maxSeq).toBe(1);

      // Another process (the seed script) writes through its own connection.
      processOps(two, S, A, [p], uuidv7(T0));
      expect(getShopState(one, S).maxSeq).toBe(2);
      expect(rt.known.products.has(p.payload.productId)).toBe(true);

      // A sale that needs both is valid on the first connection without a restart.
      const s = a.sale(c.payload.customerId, p.payload.productId);
      expect(processOps(one, S, A, [s], uuidv7(T0))[0]).toMatchObject({ status: 'applied', serverSeq: 3 });
      expect(getShopState(two, S).fold().checksum).toBe(getShopState(one, S).fold().checksum);
      // Both connections wait for the other's write lock instead of failing at once.
      expect(two.get<{ timeout: number }>('PRAGMA busy_timeout')?.timeout).toBe(5000);
    } finally {
      one.close();
      two.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('buildStateSummary', () => {
  it('a fresh shop parses as StateSummary with maxSeq 0', () => {
    const summary = StateSummary.parse(buildStateSummary(db, S));
    expect(summary).toMatchObject({ shopId: S, shopName: 'Shop T1', maxSeq: 0, checksum: { atSeq: 0 } });
    expect(summary.counts).toEqual({ ops: 0, customers: 0, products: 0, entries: 0, openConflicts: 0, duplicatesSeen: 0, rejected: 0 });
  });

  it('counts ops, customers, products, entries, open conflicts, duplicates and rejections', () => {
    const a = opMaker(A);
    const b = opMaker(B);
    const c1 = a.customer('Ravi', '9000000001');
    const c2 = a.customer('Asha');
    const p = a.product();
    const s = a.sale(c1.payload.customerId, p.payload.productId);
    const walkIn = a.sale(WALKIN_CUSTOMER_ID, p.payload.productId);
    const push = (auth: { deviceId: string; shopId: string }, ops: unknown[]) => handlePush(db, auth, { batchId: uuidv7(T0), deviceId: auth.deviceId, sentAt: T0, ops });
    push({ deviceId: A, shopId: S }, [c1, c2, p, s, walkIn, { opId: 'junk' }]); // 5 applied, 1 rejected
    push({ deviceId: A, shopId: S }, [c1, s]); // 2 duplicates
    a.setKnownSeq(5);
    b.setKnownSeq(5);
    push({ deviceId: A, shopId: S }, [a.editPhone(c1.payload.customerId, '9000000002', '9000000001')]);
    push({ deviceId: B, shopId: S }, [b.editPhone(c1.payload.customerId, '9000000003', '9000000001')]); // field conflict

    const summary = StateSummary.parse(buildStateSummary(db, S));
    expect(summary.maxSeq).toBe(7);
    expect(summary.counts).toEqual({ ops: 7, customers: 2, products: 1, entries: 2, openConflicts: 1, duplicatesSeen: 2, rejected: 1 });
    expect(summary.checksum).toEqual({ atSeq: 7, value: getShopState(db, S).fold().checksum });
    expect(summary.devices.map((d) => [d.id, d.name, d.isSimulator])).toEqual([
      [A, 'Counter A', false],
      [B, 'Counter B', false],
    ]);
  });
});
