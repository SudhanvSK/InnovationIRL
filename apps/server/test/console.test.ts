import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { StateSummary, type ConsoleEvent } from '@khata/core';
import { createApp } from '../src/app';
import { loadConfig } from '../src/config';
import { openServerDb, type ServerDb } from '../src/db/db';
import { publish, recent, subscribe } from '../src/events';

const ADMIN_KEY = 'console-test-key';

describe('events bus', () => {
  it('routes by shopId, supports wildcard and scenarios, and caps ring buffer at 200', () => {
    const seenShop: ConsoleEvent[] = [];
    const seenWild: ConsoleEvent[] = [];
    const unsub1 = subscribe('shop-ring', (e) => seenShop.push(e));
    const unsub2 = subscribe('*', (e) => seenWild.push(e));

    for (let i = 0; i < 205; i++) {
      publish({
        kind: 'pull',
        shopId: 'shop-ring',
        deviceId: 'd000000001',
        after: i,
        count: 1,
        at: i,
      });
    }
    expect(recent('shop-ring')).toHaveLength(200);
    expect(recent('shop-ring')[0]).toMatchObject({ after: 5 });
    expect(seenShop).toHaveLength(205);
    expect(seenWild.length).toBeGreaterThanOrEqual(205);

    publish({
      kind: 'scenario',
      runId: 'r1',
      scenarioId: 'S01',
      title: 'Test',
      status: 'pass',
      detail: 'ok',
      at: 999,
    });
    expect(recent('scenarios').some((e) => e.kind === 'scenario' && e.runId === 'r1')).toBe(true);

    unsub1();
    unsub2();
  });
});

describe('console routes and auth', () => {
  let db: ServerDb;
  let server: Server;
  let base: string;

  beforeAll(async () => {
    db = openServerDb(':memory:');
    db.run("INSERT INTO shops (id, code, name, join_secret_hash, allow_simulation, created_at) VALUES ('s1', 'DEV', 'Dev Shop', 'x', 1, 0)");
    db.run("INSERT INTO devices (id, shop_id, name, token_hash, is_simulator, created_at, last_seen_at) VALUES ('d000000001', 's1', 'Counter 1', 't1', 0, 1, 12345)");
    db.run("INSERT INTO devices (id, shop_id, name, token_hash, is_simulator, created_at) VALUES ('dsim000001', 's1', 'Counter SIM', 't2', 1, 2)");
    const app = createApp({ db, config: loadConfig({ NODE_ENV: 'test', ADMIN_KEY }) });
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => resolve());
    });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  });

  it('serves console static page and assets', async () => {
    const htmlRes = await fetch(`${base}/console`);
    expect(htmlRes.status).toBe(200);
    const html = await htmlRes.text();
    expect(html).toContain('KhataSetu Live Console');
    expect(html).toContain('id="device-list"');
    expect(html).toContain('id="checksum-value"');
    expect(html).toContain('id="cnt-replays"');
    expect(html).toContain('id="conflict-list"');
    expect(html).toContain('id="run-scenarios-btn"');
    expect(html).toContain('id="scenario-select"');
    expect(html).toContain('id="scenario-results-body"');
    expect(html).toContain('id="scenario-status"');
    expect(html).toContain('id="scenario-error"');

    const jsRes = await fetch(`${base}/console/console.js`);
    expect(jsRes.status).toBe(200);

    const cssRes = await fetch(`${base}/console/console.css`);
    expect(cssRes.status).toBe(200);
  });

  it('rejects /console/api/shops without cookie, logs in, and sets cookie', async () => {
    const unauth = await fetch(`${base}/console/api/shops`);
    expect(unauth.status).toBe(401);
    const unauthDev = await fetch(`${base}/console/api/devices?shop=DEV`);
    expect(unauthDev.status).toBe(401);
    const unauthSum = await fetch(`${base}/console/api/summary?shop=DEV`);
    expect(unauthSum.status).toBe(401);

    const badLogin = await fetch(`${base}/console/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ adminKey: 'wrong' }),
    });
    expect(badLogin.status).toBe(401);

    const loginRes = await fetch(`${base}/console/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ adminKey: ADMIN_KEY }),
    });
    expect(loginRes.status).toBe(200);
    const setCookie = loginRes.headers.get('set-cookie') ?? '';
    expect(setCookie).toContain('ks_console=');
    const cookie = setCookie.split(';')[0] ?? '';

    const shopsRes = await fetch(`${base}/console/api/shops`, {
      headers: { cookie },
    });
    expect(shopsRes.status).toBe(200);
    expect(await shopsRes.json()).toEqual([{ id: 's1', code: 'DEV', name: 'Dev Shop', deviceCount: 2, opCount: 0 }]);

    const devicesRes = await fetch(`${base}/console/api/devices?shop=DEV`, {
      headers: { cookie },
    });
    expect(devicesRes.status).toBe(200);
    const devList = (await devicesRes.json()) as Record<string, unknown>[];
    expect(devList).toEqual([
      { id: 'd000000001', name: 'Counter 1', is_simulator: false, last_seen_at: 12345, revoked_at: null },
      { id: 'dsim000001', name: 'Counter SIM', is_simulator: true, last_seen_at: null, revoked_at: null },
    ]);
    expect(devList[0]?.token_hash).toBeUndefined();

    const summaryRes = await fetch(`${base}/console/api/summary?shop=DEV`, {
      headers: { cookie },
    });
    expect(summaryRes.status).toBe(200);
    const summaryBody = await summaryRes.json();
    expect(StateSummary.safeParse(summaryBody).success).toBe(true);

    const adminRes = await fetch(`${base}/admin/shops`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ code: 'COOKIE1', name: 'Cookie Shop', joinSecret: 'secret123' }),
    });
    expect(adminRes.status).toBe(201);

    const ac = new AbortController();
    const sseRes = await fetch(`${base}/console/events?shop=DEV`, {
      headers: { cookie },
      signal: ac.signal,
    });
    expect(sseRes.status).toBe(200);
    expect(sseRes.headers.get('content-type')).toContain('text/event-stream');

    const testEventRes = await fetch(`${base}/console/api/test-event`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ shopCode: 'DEV' }),
    });
    expect(testEventRes.status).toBe(200);

    const reader = sseRes.body?.getReader();
    expect(reader).toBeTruthy();
    let collected = '';
    if (reader) {
      const dec = new TextDecoder();
      while (!collected.includes('"kind":"batch"')) {
        const chunk = await reader.read();
        if (chunk.done) break;
        collected += dec.decode(chunk.value);
      }
      ac.abort();
    }
    expect(collected).toContain('retry: 3000');
    expect(collected).toContain('"kind":"batch"');
  });
});
