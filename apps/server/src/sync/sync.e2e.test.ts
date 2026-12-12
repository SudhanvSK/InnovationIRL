// A4 end to end: two phones (LocalEngine on node:sqlite) sync through the sync client and the fetch transport with
// the real server (createApp on port 0, in-memory DB, shop and devices made through the real admin and register
// routes). Covers offline edits that conflict, a lost ack, batch replay, a flaky network and a server epoch change.
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import {
  chaosTransport,
  createFetchTransport,
  createLocalEngine,
  RegisterResponse,
  replayLastBatch,
  runSyncCycle,
  type LocalEngine,
  type Result,
  type SyncChaos,
  type SyncCycleResult,
} from '@khata/core';
import { createTestDb, seededRandom } from '@khata/core/testing';
import { createApp } from '../app';
import { loadConfig } from '../config';
import { openServerDb, type ServerDb } from '../db/db';
import { buildStateSummary } from './shopState';

const ADMIN_KEY = 'e2e-admin-key';
const JOIN_SECRET = 'e2e-join-secret';

type TestServer = { db: ServerDb; base: string; shopId: string; close(): Promise<void> };
const cleanups: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const c of cleanups.splice(0).reverse()) await c();
});

async function startServer(): Promise<TestServer> {
  const db = openServerDb(':memory:');
  const app = createApp({ db, config: loadConfig({ NODE_ENV: 'test', ADMIN_KEY }) });
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const res = await fetch(`${base}/admin/shops`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-admin-key': ADMIN_KEY },
    body: JSON.stringify({ code: 'E2E', name: 'E2E Shop', joinSecret: JOIN_SECRET }),
  });
  expect(res.status).toBe(201);
  const shopId = ((await res.json()) as { id: string }).id;
  const srv: TestServer = {
    db,
    base,
    shopId,
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      db.close();
    },
  };
  cleanups.push(srv.close);
  return srv;
}

type Phone = {
  name: string;
  engine: LocalEngine;
  /** Judge switches and the simulated clock, as A5's SyncEngine will hold them. */
  st: { offline: boolean; flaky: boolean; skewMs: number; offsetMs: number; chaos: SyncChaos; token: string | null; base: string };
  sync(): Promise<SyncCycleResult>;
  replay(mode: 'same_batch' | 'new_batch'): ReturnType<typeof replayLastBatch>;
  pending(): number;
  syncRows(): { action: string; summary: string }[];
};

async function phone(srv: TestServer, name: string, deviceId: string, random: () => number = Math.random): Promise<Phone> {
  const db = createTestDb();
  cleanups.push(() => db.close());
  const st: Phone['st'] = { offline: false, flaky: false, skewMs: 0, offsetMs: 0, chaos: {}, token: null, base: srv.base };
  const deviceNow = () => Date.now() + st.skewMs;
  const engine = createLocalEngine({ db, deviceId, deviceName: name, now: () => deviceNow() + st.offsetMs });

  const reg = await fetch(`${srv.base}/v1/devices/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ shopCode: 'E2E', joinSecret: JOIN_SECRET, deviceId, deviceName: name }),
  });
  expect(reg.status).toBe(200);
  const r = RegisterResponse.parse(await reg.json());
  st.token = r.deviceToken;
  engine.meta.set('server_epoch', r.serverEpoch);
  engine.meta.set('registered', '1');

  const transport = () => chaosTransport(createFetchTransport({ baseUrl: st.base, token: () => st.token }), { flaky: () => st.flaky, random });
  const opts = { now: deviceNow, isOffline: () => st.offline, chaos: st.chaos };
  return {
    name,
    engine,
    st,
    async sync() {
      const res = await runSyncCycle(engine, transport(), { ...opts, batchSize: 10 });
      if (res.clockOffsetMs !== null) st.offsetMs = res.clockOffsetMs;
      return res;
    },
    replay: (mode) => replayLastBatch(engine, transport(), mode, opts),
    pending: () => engine.pendingOps(1000).length,
    syncRows: () => engine.q.audit({ category: 'sync', limit: 500 }).map((a) => ({ action: a.action, summary: a.summary })),
  };
}

function ok<T>(r: Result<T>): T {
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r.value;
}

const serverOpCount = (srv: TestServer) => srv.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM ops WHERE shop_id = ?', [srv.shopId])?.n ?? 0;
const serverChecksum = (srv: TestServer) => buildStateSummary(srv.db, srv.shopId).checksum.value;
const cursor = (p: Phone) => Number(p.engine.meta.get('sync_cursor') ?? '0');

/** Sync each phone in order, twice (everyone then has everything); every cycle must succeed. */
async function syncAll(...phones: Phone[]): Promise<SyncCycleResult[]> {
  const out: SyncCycleResult[] = [];
  for (let round = 0; round < 2; round++) {
    for (const p of phones) {
      const r = await p.sync();
      expect(r.error, `${p.name}: ${r.message}`).toBeNull();
      out.push(r);
    }
  }
  return out;
}

/** Every phone: same checksum as the server, verified by the last cycle, projections equal to a full fold. */
function expectConverged(srv: TestServer, phones: Phone[], last: SyncCycleResult[]): string {
  const expected = serverChecksum(srv);
  for (const p of phones) {
    expect(p.engine.checksum(), p.name).toBe(expected);
    expect(p.pending(), p.name).toBe(0);
    expect(cursor(p), p.name).toBe(serverOpCount(srv));
    expect(p.engine.integrity().mismatches, p.name).toEqual([]);
  }
  for (const r of last.slice(-phones.length)) {
    expect(r.checksumMatch).toBe(true);
    expect(r.serverChecksum).toBe(expected);
  }
  return expected;
}

/** One customer and one product made on phone a, synced to b. */
async function shopOn(a: Phone, b: Phone) {
  const ravi = ok(a.engine.cmd.createCustomer({ name: 'Ravi Kumar', phone: '9000000011' })).customerId;
  const rice = ok(a.engine.cmd.createProduct({ name: 'Rice', unit: 'kg', pricePaise: 6000, lowStockMilli: 500, openingStockMilli: 3000 })).productId;
  ok(a.engine.cmd.recordSale({ customerId: ravi, lines: [{ productId: rice, qtyMilli: 1000, unitPricePaise: 6000 }] }));
  const first = await a.sync();
  expect(first).toMatchObject({ ok: true, pushed: 3, applied: 3, duplicates: 0, rejected: 0, checksumMatch: true, error: null });
  const second = await b.sync();
  expect(second).toMatchObject({ ok: true, pushed: 0, pulled: 3, checksumMatch: true });
  return { ravi, rice };
}

describe('sync e2e: two phones, real server over HTTP', () => {
  it('offline edits on both phones converge to the server checksum, with the conflicts on both', async () => {
    const srv = await startServer();
    const a = await phone(srv, 'Counter A', 'da00000001');
    const b = await phone(srv, 'Counter B', 'db00000001');
    const { ravi, rice } = await shopOn(a, b);

    a.st.offline = b.st.offline = true;
    ok(a.engine.cmd.updateCustomer(ravi, { phone: '9000000012' }));
    ok(a.engine.cmd.recordPayment({ customerId: ravi, amountPaise: 6000, method: 'cash' }));
    ok(a.engine.cmd.recordSale({ customerId: ravi, lines: [{ productId: rice, qtyMilli: 1500, unitPricePaise: 6000 }] }));
    ok(b.engine.cmd.updateCustomer(ravi, { phone: '9000000013' }));
    ok(b.engine.cmd.recordPayment({ customerId: ravi, amountPaise: 6000, method: 'upi' }));
    ok(b.engine.cmd.recordSale({ customerId: ravi, lines: [{ productId: rice, qtyMilli: 1500, unitPricePaise: 6000 }] }));

    const offline = await a.sync();
    expect(offline).toMatchObject({ ok: false, error: 'offline', pushed: 0 });
    expect(serverOpCount(srv)).toBe(3);
    expect(a.pending()).toBe(3);

    a.st.offline = b.st.offline = false;
    const results = await syncAll(a, b);
    expect(results[0]).toMatchObject({ pushed: 3, applied: 3 });
    expect(results[1]).toMatchObject({ pushed: 3, applied: 3, pulled: 3 });
    expect(results[2]).toMatchObject({ pushed: 0, pulled: 3 });
    expectConverged(srv, [a, b], results);
    expect(serverOpCount(srv)).toBe(9);

    const kinds = (p: Phone) => p.engine.q.conflicts('open').map((c) => c.kind).sort();
    expect(kinds(a)).toEqual(['duplicate_payment', 'field', 'oversell']);
    const ids = (p: Phone) => p.engine.q.conflicts('all').map((c) => c.id).sort();
    expect(ids(b)).toEqual(ids(a));
    expect(buildStateSummary(srv.db, srv.shopId).counts.openConflicts).toBe(3);

    // History: who sent what, without customer data.
    const rows = b.syncRows();
    expect(rows.some((r) => r.action === 'sync.pull' && r.summary.includes('Counter A'))).toBe(true);
    expect(rows.some((r) => r.action === 'sync.push')).toBe(true);
    expect(rows.some((r) => r.action === 'sync.verified')).toBe(true);
    for (const r of [...a.syncRows(), ...rows]) expect(r.summary).not.toMatch(/Ravi|90000000/);
  });

  it('a lost ack leaves the ops pending; the next cycle gets duplicates with the same seqs and verifies', async () => {
    const srv = await startServer();
    const a = await phone(srv, 'Counter A', 'da00000002');
    const b = await phone(srv, 'Counter B', 'db00000002');
    const { ravi } = await shopOn(a, b);

    ok(a.engine.cmd.recordPayment({ customerId: ravi, amountPaise: 2000, method: 'cash' }));
    ok(a.engine.cmd.recordPayment({ customerId: ravi, amountPaise: 1000, method: 'upi' }));
    a.st.chaos.dropNextAck = true;
    const lost = await a.sync();
    expect(lost).toMatchObject({ ok: false, error: 'ack_lost', pushed: 0 });
    expect(a.st.chaos.dropNextAck).toBe(false);
    expect(serverOpCount(srv)).toBe(5); // the server applied them
    expect(a.pending()).toBe(2); // the phone does not know
    expect(a.syncRows().some((r) => r.action === 'sync.error' && r.summary.includes('Ack lost'))).toBe(true);

    // Single flight: a second cycle started at the same time does nothing.
    const [again, busy] = await Promise.all([a.sync(), a.sync()]);
    expect(busy).toMatchObject({ ok: false, error: 'busy' });
    expect(again).toMatchObject({ ok: true, pushed: 2, applied: 0, duplicates: 2, checksumMatch: true });
    expect(serverOpCount(srv)).toBe(5);
    expect(buildStateSummary(srv.db, srv.shopId).counts.duplicatesSeen).toBe(2);

    // Local seqs equal the server's (no op stored twice under two seqs).
    const local = a.engine.db.all<{ op_id: string; server_seq: number }>("SELECT op_id, server_seq FROM ops WHERE sync_status = 'acked' ORDER BY server_seq");
    const remote = srv.db.all<{ op_id: string; server_seq: number }>('SELECT op_id, server_seq FROM ops WHERE shop_id = ? ORDER BY server_seq', [srv.shopId]);
    expect(local).toEqual(remote);

    expectConverged(srv, [a, b], await syncAll(a, b));
    expect(b.engine.q.customer(ravi)?.balancePaise).toBe(6000 - 3000);
  });

  it('replaying the last batch (same and new batch id) applies nothing twice', async () => {
    const srv = await startServer();
    const a = await phone(srv, 'Counter A', 'da00000003');
    const b = await phone(srv, 'Counter B', 'db00000003');
    const none = await b.replay('same_batch');
    expect(none).toMatchObject({ ok: false, error: 'bad_request' });

    const { ravi } = await shopOn(a, b);
    const original = JSON.parse(a.engine.meta.get('last_batch_json') ?? 'null') as { batchId: string; ops: { opId: string }[] };
    expect(original.ops).toHaveLength(3);

    const same = await a.replay('same_batch');
    expect(same).toMatchObject({ ok: true, replayed: true, applied: 3, duplicates: 0, rejected: 0 });
    expect(same.response?.batchId).toBe(original.batchId);
    const replayCount = srv.db.get<{ n: number }>('SELECT replay_count AS n FROM batches WHERE batch_id = ?', [original.batchId])?.n;
    expect(replayCount).toBe(1);

    const fresh = await a.replay('new_batch');
    expect(fresh).toMatchObject({ ok: true, replayed: false, applied: 0, duplicates: 3, rejected: 0 });
    expect(fresh.response?.batchId).not.toBe(original.batchId);
    expect(fresh.response?.results.map((r) => r.serverSeq)).toEqual([1, 2, 3]);
    expect(serverOpCount(srv)).toBe(3);
    expect(a.syncRows().filter((r) => r.action === 'sync.replay')).toHaveLength(2);

    ok(b.engine.cmd.recordPayment({ customerId: ravi, amountPaise: 6000, method: 'cash' }));
    expectConverged(srv, [a, b], await syncAll(a, b));
    expect(a.engine.q.customer(ravi)?.balancePaise).toBe(0);
  });

  it('a flaky network (answers lost before and after the server) still converges with every op once', async () => {
    const srv = await startServer();
    const a = await phone(srv, 'Counter A', 'da00000004', seededRandom(4));
    const b = await phone(srv, 'Counter B', 'db00000004', seededRandom(44));
    const { ravi, rice } = await shopOn(a, b);

    for (const [p, tag] of [
      [a, 'A'],
      [b, 'B'],
    ] as const) {
      for (let i = 0; i < 8; i++) {
        const c = ok(p.engine.cmd.createCustomer({ name: `Customer ${tag}${i}`, phone: `90000000${tag === 'A' ? 2 : 4}${i}` })).customerId;
        ok(p.engine.cmd.recordSale({ customerId: c, lines: [{ productId: rice, qtyMilli: 100, unitPricePaise: 6000 }] }));
        ok(p.engine.cmd.recordPayment({ customerId: i % 2 === 0 ? c : ravi, amountPaise: 100 + i, method: 'cash' }));
      }
    }
    const made = 3 + 2 * 24;
    a.st.flaky = b.st.flaky = true;
    const errors = new Map<string, number>();
    let rounds = 0;
    for (; rounds < 100; rounds++) {
      const ra = await a.sync();
      const rb = await b.sync();
      for (const r of [ra, rb]) if (r.error) errors.set(r.message, (errors.get(r.message) ?? 0) + 1);
      if (ra.checksumMatch && rb.checksumMatch && a.pending() + b.pending() === 0 && cursor(a) === made && cursor(b) === made) break;
    }
    expect(rounds).toBeLessThan(100);
    expect([...errors.keys()].some((m) => m.includes('before reaching'))).toBe(true);
    expect([...errors.keys()].some((m) => m.includes('lost on the way back'))).toBe(true);
    expect(buildStateSummary(srv.db, srv.shopId).counts.duplicatesSeen).toBeGreaterThan(0);

    a.st.flaky = b.st.flaky = false;
    expectConverged(srv, [a, b], await syncAll(a, b));
    expect(serverOpCount(srv)).toBe(made);
    expect(a.engine.exportOps()).toHaveLength(made);
    expect(b.engine.exportOps()).toHaveLength(made);
    expect(buildStateSummary(srv.db, srv.shopId).counts.rejected).toBe(0);
  });

  it('a server epoch change stops the cycle and changes nothing on the phone', async () => {
    const srv = await startServer();
    const a = await phone(srv, 'Counter A', 'da00000005');
    const b = await phone(srv, 'Counter B', 'db00000005');
    const { ravi } = await shopOn(a, b);
    const oldEpoch = a.engine.meta.get('server_epoch');
    ok(a.engine.cmd.recordPayment({ customerId: ravi, amountPaise: 500, method: 'cash' }));

    srv.db.run("UPDATE meta SET value = 'e2e-new-epoch' WHERE key = 'server_epoch'");
    const before = { cursor: cursor(a), rows: a.syncRows().length, checksum: a.engine.checksum() };
    const r = await a.sync();
    expect(r).toMatchObject({ ok: false, epochChanged: true, error: 'epoch_changed', pushed: 0, pulled: 0 });
    // The server took the push (its token still works), but the phone committed nothing: the op stays pending.
    expect(a.pending()).toBe(1);
    expect({ cursor: cursor(a), rows: a.syncRows().length, checksum: a.engine.checksum() }).toEqual(before);
    expect(a.engine.meta.get('server_epoch')).toBe(oldEpoch);
    expect((await a.sync()).epochChanged).toBe(true); // stays stopped until the phone is reset

    // A phone with nothing to send finds out on its first pull.
    const rb = await b.sync();
    expect(rb).toMatchObject({ ok: false, epochChanged: true, pulled: 0 });
    expect(cursor(b)).toBe(3);
    expect(await a.replay('same_batch')).toMatchObject({ ok: false, epochChanged: true, error: 'epoch_changed' });

    // A server recreated from scratch does not know the phone's token at all.
    const fresh = await startServer();
    a.st.base = fresh.base;
    const r401 = await a.sync();
    expect(r401).toMatchObject({ ok: false, error: 'unauthorized' });
    expect(r401.message).toMatch(/reset this device/);
  });

  it('a phone with a wrong clock learns the server offset and stamps new ops with corrected time', async () => {
    const srv = await startServer();
    const a = await phone(srv, 'Counter A', 'da00000006');
    a.st.skewMs = 10 * 60_000;
    ok(a.engine.cmd.createCustomer({ name: 'Skewed', phone: null }));
    const r = await a.sync();
    expect(r.ok).toBe(true);
    expect(Math.abs((r.clockOffsetMs ?? 0) + a.st.skewMs)).toBeLessThan(2000);
    expect(Number(a.engine.meta.get('clock_offset_ms'))).toBe(r.clockOffsetMs);
    const { customerId } = ok(a.engine.cmd.createCustomer({ name: 'On time', phone: null }));
    const op = a.engine.exportOps().find((o) => o.type === 'customer.create' && o.payload.customerId === customerId);
    expect(Math.abs((op?.wallTime ?? 0) - Date.now())).toBeLessThan(2000);
  });
});
