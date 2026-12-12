import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RegisterResponse } from '@khata/core';
import { createApp } from '../src/app';
import { hashSecret, verifySecret } from '../src/auth';
import { loadConfig } from '../src/config';
import { openServerDb } from '../src/db/db';

const ADMIN_KEY = 'test-admin-secret';

async function startTestServer() {
  const db = openServerDb(':memory:');
  const config = loadConfig({ NODE_ENV: 'test', ADMIN_KEY });
  const app = createApp({ db, config });
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    db,
    base,
    async close() {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      db.close();
    },
  };
}

describe('secret hashing', () => {
  it('hashes and verifies secrets with scrypt', () => {
    const h = hashSecret('my-join-secret');
    expect(h.startsWith('scrypt$')).toBe(true);
    expect(verifySecret('my-join-secret', h)).toBe(true);
    expect(verifySecret('wrong-secret', h)).toBe(false);
    expect(verifySecret('my-join-secret', 'bad-format')).toBe(false);
  });
});

describe('POST /admin/shops and POST /v1/devices/register', () => {
  let ctx: Awaited<ReturnType<typeof startTestServer>>;

  beforeAll(async () => {
    ctx = await startTestServer();
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('rejects /admin/shops without valid x-admin-key', async () => {
    const res = await fetch(`${ctx.base}/admin/shops`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: 'DEV', name: 'Dev Shop', joinSecret: 'secret123' }),
    });
    expect(res.status).toBe(401);
  });

  it('creates a shop, registers a device, and authorizes GET /v1/devices', async () => {
    const createRes = await fetch(`${ctx.base}/admin/shops`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-admin-key': ADMIN_KEY },
      body: JSON.stringify({ code: 'DEV', name: 'Dev Shop', joinSecret: 'secret123' }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { id: string; code: string; name: string };
    expect(created.code).toBe('DEV');

    const dupRes = await fetch(`${ctx.base}/admin/shops`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-admin-key': ADMIN_KEY },
      body: JSON.stringify({ code: 'DEV', name: 'Dup Shop', joinSecret: 'secret123' }),
    });
    expect(dupRes.status).toBe(400);
    expect(await dupRes.json()).toEqual({ error: { code: 'BAD_REQUEST', message: 'code exists' } });

    const regRes = await fetch(`${ctx.base}/v1/devices/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        shopCode: 'DEV',
        joinSecret: 'secret123',
        deviceId: 'd000000001',
        deviceName: 'Counter 1',
      }),
    });
    expect(regRes.status).toBe(200);
    const regBody = await regRes.json();
    const parsed = RegisterResponse.safeParse(regBody);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    const devRes = await fetch(`${ctx.base}/v1/devices`, {
      headers: { authorization: `Bearer ${parsed.data.deviceToken}` },
    });
    expect(devRes.status).toBe(200);
    expect(await devRes.json()).toEqual({
      devices: [{ id: 'd000000001', name: 'Counter 1', isSimulator: false }],
    });
  });

  it('returns 401 on wrong join secret and 404 on unknown shop', async () => {
    const wrongSecret = await fetch(`${ctx.base}/v1/devices/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        shopCode: 'DEV',
        joinSecret: 'wrong-secret',
        deviceId: 'd000000002',
        deviceName: 'Counter 2',
      }),
    });
    expect(wrongSecret.status).toBe(401);
    expect(await wrongSecret.json()).toMatchObject({ error: { code: 'BAD_JOIN_SECRET' } });

    const unknownShop = await fetch(`${ctx.base}/v1/devices/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        shopCode: 'NOPE',
        joinSecret: 'secret123',
        deviceId: 'd000000002',
        deviceName: 'Counter 2',
      }),
    });
    expect(unknownShop.status).toBe(404);
    expect(await unknownShop.json()).toMatchObject({ error: { code: 'SHOP_NOT_FOUND' } });
  });

  it('returns 403 when registering an existing deviceId in a different shop', async () => {
    await fetch(`${ctx.base}/admin/shops`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-admin-key': ADMIN_KEY },
      body: JSON.stringify({ code: 'OTHER', name: 'Other Shop', joinSecret: 'other123' }),
    });
    const res = await fetch(`${ctx.base}/v1/devices/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        shopCode: 'OTHER',
        joinSecret: 'other123',
        deviceId: 'd000000001',
        deviceName: 'Counter 1',
      }),
    });
    expect(res.status).toBe(403);
  });
});

describe('register rate limit', () => {
  it('returns 429 on the 11th attempt within window', async () => {
    const ctx = await startTestServer();
    try {
      let lastStatus = 0;
      for (let i = 1; i <= 11; i++) {
        const res = await fetch(`${ctx.base}/v1/devices/register`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            shopCode: 'MISSING',
            joinSecret: 'secret123',
            deviceId: 'd000000009',
            deviceName: 'Counter 9',
          }),
        });
        lastStatus = res.status;
        if (i <= 10) expect(res.status).toBe(404);
      }
      expect(lastStatus).toBe(429);
    } finally {
      await ctx.close();
    }
  });

  it('behind one proxy hop, limits each client IP from X-Forwarded-For on its own', async () => {
    const ctx = await startTestServer();
    const register = (forwardedFor: string) =>
      fetch(`${ctx.base}/v1/devices/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': forwardedFor },
        body: JSON.stringify({ shopCode: 'MISSING', joinSecret: 'secret123', deviceId: 'd000000009', deviceName: 'Counter 9' }),
      });
    try {
      for (let i = 1; i <= 10; i++) expect((await register('203.0.113.10')).status).toBe(404);
      expect((await register('203.0.113.10')).status).toBe(429);
      // A spoofed left-most entry does not escape the limit: the proxy appends the real address on the right.
      expect((await register('198.51.100.7, 203.0.113.10')).status).toBe(429);
      // Another phone behind the same proxy has its own budget.
      expect((await register('203.0.113.20')).status).toBe(404);
    } finally {
      await ctx.close();
    }
  });
});
