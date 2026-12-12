// A4 unit tests for the sync client guards and the transports, with in-memory transports (the HTTP path is covered by
// apps/server/src/sync/sync.e2e.test.ts against the real server).
import { afterEach, describe, expect, it } from 'vitest';
import { createTestDb } from '../testing';
import { stateChecksum } from '../fold/checksum';
import { foldShop } from '../fold/foldShop';
import { createLocalEngine, type LocalEngine } from '../local/engine';
import { MemoryServer } from '../local/testkit';
import type { SqlDb } from '../local/sqlDb';
import type { PullResponse, PushRequest, PushResponse } from '../model/api';
import { runSyncCycle, TransportError, type Transport } from './client';
import { chaosTransport, createFetchTransport } from './transport';

const T0 = Date.UTC(2026, 11, 12, 6, 0);
const open: (SqlDb & { close(): void })[] = [];
afterEach(() => {
  for (const db of open.splice(0)) db.close();
});

function engine(deviceId = 'da00000001'): LocalEngine {
  const db = createTestDb();
  open.push(db);
  let t = T0;
  return createLocalEngine({ db, deviceId, deviceName: 'Counter A', now: () => (t += 1000) });
}

type Tweaks = { results?: (r: PushResponse) => PushResponse; page?: (p: PullResponse) => PullResponse; onPull?: () => void };

/** The sync contract over MemoryServer (real validator, receipts, paging, checksum on the last page). */
function memTransport(server: MemoryServer, deviceId: string, tw: Tweaks = {}): Transport & { pushes: number; pulls: number } {
  const t = {
    pushes: 0,
    pulls: 0,
    async push(req: PushRequest): Promise<PushResponse> {
      t.pushes++;
      const res: PushResponse = { batchId: req.batchId, replayed: false, results: server.push(deviceId, req.ops), serverTime: T0, serverEpoch: 'e1' };
      return tw.results ? tw.results(res) : res;
    },
    async pull(after: number, limit: number): Promise<PullResponse> {
      t.pulls++;
      tw.onPull?.();
      const p = server.pull(after, limit);
      const checksum = p.hasMore ? null : { atSeq: server.maxSeq, value: stateChecksum(foldShop(server.seqOps())) };
      const page: PullResponse = { ...p, serverTime: T0, serverEpoch: 'e1', checksum, devices: [{ id: 'db00000001', name: 'Counter B', isSimulator: false }] };
      return tw.page ? tw.page(page) : page;
    },
  };
  return t;
}

const opts = { now: () => T0 };

function fiveOps(e: LocalEngine): void {
  for (let i = 0; i < 5; i++) {
    const r = e.cmd.createCustomer({ name: `Customer ${i}`, phone: null });
    expect(r.ok).toBe(true);
  }
}

describe('runSyncCycle', () => {
  it('pushes in batches, pulls in pages and verifies the checksum', async () => {
    const server = new MemoryServer();
    const b = engine('db00000001');
    for (let i = 0; i < 3; i++) b.cmd.createCustomer({ name: `B ${i}`, phone: null });
    await runSyncCycle(b, memTransport(server, b.deviceId), opts);
    const a = engine();
    fiveOps(a);
    const t = memTransport(server, a.deviceId);
    const r = await runSyncCycle(a, t, { ...opts, batchSize: 2, pageSize: 2 });
    expect(r).toMatchObject({ ok: true, pushed: 5, applied: 5, pulled: 3, checksumMatch: true, checksumAtSeq: 8, error: null });
    expect(t.pushes).toBe(3);
    expect(t.pulls).toBe(4);
    expect(r.localChecksum).toBe(r.serverChecksum);
    expect(a.q.audit({ category: 'sync' }).map((x) => x.summary)).toContain('Received 3 changes from Counter B');
  });

  it('does not compare when the cursor is not at the server checksum, or when new ops wait in the outbox', async () => {
    const server = new MemoryServer();
    const a = engine();
    fiveOps(a);
    const ahead = await runSyncCycle(a, memTransport(server, a.deviceId, { page: (p) => ({ ...p, checksum: p.checksum && { ...p.checksum, atSeq: p.checksum.atSeq + 1 } }) }), opts);
    expect(ahead).toMatchObject({ ok: true, checksumMatch: null, localChecksum: null });

    const tapDuringSync = memTransport(server, a.deviceId, { onPull: () => void a.cmd.createCustomer({ name: 'Walk in during sync', phone: null }) });
    const busyOutbox = await runSyncCycle(a, tapDuringSync, opts);
    expect(busyOutbox).toMatchObject({ ok: true, checksumMatch: null });
    expect(a.pendingOps(10)).toHaveLength(1);
  });

  it('raises the alarm on a checksum mismatch', async () => {
    const server = new MemoryServer();
    const a = engine();
    fiveOps(a);
    const r = await runSyncCycle(a, memTransport(server, a.deviceId, { page: (p) => ({ ...p, checksum: p.checksum && { ...p.checksum, value: 'f'.repeat(64) } }) }), opts);
    expect(r).toMatchObject({ ok: true, checksumMatch: false });
    expect(r.message).toMatch(/mismatch/);
    expect(a.q.audit({ category: 'sync' }).some((x) => x.action === 'sync.checksum_mismatch')).toBe(true);
  });

  it('marks nothing when the results do not answer the batch op for op', async () => {
    const server = new MemoryServer();
    const a = engine();
    fiveOps(a);
    const r = await runSyncCycle(a, memTransport(server, a.deviceId, { results: (res) => ({ ...res, results: [...res.results].reverse() }) }), opts);
    expect(r).toMatchObject({ ok: false, error: 'bad_response', pushed: 0 });
    expect(a.pendingOps(10)).toHaveLength(5);
    expect(a.meta.get('last_batch_json')).toBeNull();
  });

  it('stops on a page that does not continue the log, keeping the cursor', async () => {
    const server = new MemoryServer();
    const a = engine();
    fiveOps(a);
    const r = await runSyncCycle(a, memTransport(server, a.deviceId, { page: (p) => ({ ...p, nextAfter: 0, ops: p.ops.slice(1) }) }), opts);
    expect(r).toMatchObject({ ok: false, error: 'bad_response', pushed: 5 });
    expect(a.meta.get('sync_cursor') ?? '0').toBe('0');
    expect(a.q.audit({ category: 'sync' }).map((x) => x.action)).toEqual(expect.arrayContaining(['sync.push', 'sync.error']));
  });

  it('goes offline mid-cycle: the pushed batch is kept, the pull does not start', async () => {
    const server = new MemoryServer();
    const a = engine();
    fiveOps(a);
    let offline = false;
    const t = memTransport(server, a.deviceId);
    const inner = t.push.bind(t);
    t.push = async (req) => {
      const res = await inner(req);
      offline = true;
      return res;
    };
    const r = await runSyncCycle(a, t, { ...opts, batchSize: 3, isOffline: () => offline });
    expect(r).toMatchObject({ ok: false, error: 'offline', pushed: 3 });
    expect(a.pendingOps(10)).toHaveLength(2);
    expect(t.pulls).toBe(0);
  });
});

describe('createFetchTransport', () => {
  const req: PushRequest = { batchId: '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b', deviceId: 'da00000001', sentAt: T0, ops: [{}] };
  const reply = (status: number, body: unknown) => async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  const transport = (f: typeof fetch, token: string | null = 'tok') => createFetchTransport({ baseUrl: 'http://x/', token: () => token, timeoutMs: 30, fetch: f });
  const errorOf = async (p: Promise<unknown>) => {
    try {
      await p;
    } catch (e) {
      return e instanceof TransportError ? { kind: e.kind, status: e.status, message: e.message } : { kind: 'other', status: null, message: String(e) };
    }
    return null;
  };

  it('sends the token and parses a pull page', async () => {
    let seen: { url: string; auth: string | undefined } | null = null;
    const page: PullResponse = { ops: [], nextAfter: 7, hasMore: false, serverTime: T0, serverEpoch: 'e1', checksum: { atSeq: 7, value: 'abc' }, devices: [] };
    const f = (async (url: string, init: RequestInit) => {
      seen = { url, auth: (init.headers as Record<string, string>).authorization };
      return new Response(JSON.stringify(page), { status: 200 });
    }) as unknown as typeof fetch;
    expect(await transport(f).pull(7, 500)).toEqual(page);
    expect(seen).toEqual({ url: 'http://x/v1/sync/pull?after=7&limit=500', auth: 'Bearer tok' });
  });

  it('maps failures to error kinds', async () => {
    const asFetch = (fn: () => Promise<Response>) => fn as unknown as typeof fetch;
    expect(await errorOf(transport(asFetch(reply(200, {}))).push(req))).toMatchObject({ kind: 'bad_response', status: 200 });
    expect(await errorOf(transport(asFetch(reply(401, { error: { code: 'UNAUTHORIZED', message: 'x' } }))).push(req))).toMatchObject({ kind: 'unauthorized', status: 401 });
    expect(await errorOf(transport(asFetch(reply(403, { error: { code: 'FORBIDDEN', message: 'x' } }))).push(req))).toMatchObject({ kind: 'forbidden', status: 403 });
    expect(await errorOf(transport(asFetch(reply(429, 'busy'))).push(req))).toMatchObject({ kind: 'rate_limited' });
    expect(await errorOf(transport(asFetch(reply(500, { error: { code: 'INTERNAL', message: 'disk full' } }))).push(req))).toMatchObject({ kind: 'server', message: 'disk full' });
    expect(await errorOf(transport(asFetch(reply(200, 'not json'))).push(req))).toMatchObject({ kind: 'bad_response' });
    expect(await errorOf(transport(asFetch(async () => Promise.reject(new TypeError('fetch failed')))).push(req))).toMatchObject({ kind: 'network' });
    expect(await errorOf(transport(asFetch(reply(200, {})), null).push(req))).toMatchObject({ kind: 'unauthorized' });
    const hang = ((_u: string, init: RequestInit) =>
      new Promise((_r, reject) => init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))))) as unknown as typeof fetch;
    expect(await errorOf(transport(hang).push(req))).toMatchObject({ kind: 'timeout' });
  });
});

describe('chaosTransport', () => {
  it('fails before sending, after sending, or not at all, only while flaky', async () => {
    const rolls = [0.1, 0.3, 0.9];
    let flaky = true;
    let sent = 0;
    const inner: Transport = {
      push: async () => {
        sent++;
        return { batchId: 'b', replayed: false, results: [], serverTime: 0, serverEpoch: 'e' };
      },
      pull: async () => {
        throw new Error('unused');
      },
    };
    const t = chaosTransport(inner, { flaky: () => flaky, random: () => rolls.shift() ?? 0 });
    const req = {} as PushRequest;
    await expect(t.push(req)).rejects.toThrow(/before reaching/);
    expect(sent).toBe(0);
    await expect(t.push(req)).rejects.toThrow(/lost on the way back/);
    expect(sent).toBe(1);
    await expect(t.push(req)).resolves.toMatchObject({ batchId: 'b' });
    flaky = false;
    await expect(t.push(req)).resolves.toMatchObject({ batchId: 'b' });
    expect(sent).toBe(3);
  });
});
