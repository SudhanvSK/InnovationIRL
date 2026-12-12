import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sha256Hex } from '@khata/core';
import { createApp } from '../src/app';
import { loadConfig } from '../src/config';
import { openServerDb, type ServerDb } from '../src/db/db';

let db: ServerDb;
let server: Server;
let base: string;
const TOKEN = 'sec-test-token-1';

beforeAll(async () => {
  db = openServerDb(':memory:');
  db.run("INSERT INTO shops (id, code, name, join_secret_hash, allow_simulation, created_at) VALUES ('s1', 'DEV', 'Dev Shop', 'x', 1, 0)");
  db.run("INSERT INTO devices (id, shop_id, name, token_hash, is_simulator, created_at) VALUES ('d000000001', 's1', 'Counter 1', ?, 0, 1)", [sha256Hex(TOKEN)]);
  const app = createApp({ db, config: loadConfig({ NODE_ENV: 'test' }) });
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => resolve());
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  db.close();
});

describe('security hardening', () => {
  it('sets security headers and disables x-powered-by', async () => {
    const healthRes = await fetch(`${base}/health`);
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get('x-powered-by')).toBeNull();
    expect(healthRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(healthRes.headers.get('x-frame-options')).toBe('DENY');
    expect(healthRes.headers.get('referrer-policy')).toBe('no-referrer');
    expect(healthRes.headers.get('cache-control')).toBeNull();

    const apiRes = await fetch(`${base}/v1/devices`, {
      headers: { authorization: `Bearer ${TOKEN}` },
    });
    expect(apiRes.status).toBe(200);
    expect(apiRes.headers.get('cache-control')).toBe('no-store');
    expect(apiRes.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('rejects a 3 MB JSON body with 413', async () => {
    const big = JSON.stringify({ pad: 'a'.repeat(3 * 1024 * 1024) });
    const res = await fetch(`${base}/v1/devices/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: big,
    });
    expect(res.status).toBe(413);
  });

  it('rate limits /v1/sync/push at 120 requests per minute per device', async () => {
    let lastStatus = 0;
    for (let i = 0; i < 121; i++) {
      const res = await fetch(`${base}/v1/sync/push`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${TOKEN}`,
          'content-type': 'application/json',
        },
        body: '{}',
      });
      lastStatus = res.status;
      if (i < 120) expect(res.status).not.toBe(429);
    }
    expect(lastStatus).toBe(429);
  });
});
