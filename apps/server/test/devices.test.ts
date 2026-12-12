// GOLDEN SERVER TEST: start the real app on port 0 with an in-memory DB, insert rows directly, call it with fetch.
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
const TOKEN = 'test-token-1';

beforeAll(async () => {
  db = openServerDb(':memory:');
  db.run("INSERT INTO shops (id, code, name, join_secret_hash, allow_simulation, created_at) VALUES ('s1', 'DEV', 'Dev Shop', 'x', 1, 0)");
  db.run("INSERT INTO devices (id, shop_id, name, token_hash, is_simulator, created_at) VALUES ('d000000001', 's1', 'Counter 1', ?, 0, 1)", [sha256Hex(TOKEN)]);
  db.run("INSERT INTO devices (id, shop_id, name, token_hash, is_simulator, created_at, revoked_at) VALUES ('d000000002', 's1', 'Old phone', 'h2', 0, 2, 5)");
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

describe('GET /health', () => {
  it('returns ok with server time and version', async () => {
    const res = await fetch(`${base}/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; serverTime: number; version: string };
    expect(body.ok).toBe(true);
    expect(body.version).toBe('0.1.0');
    expect(typeof body.serverTime).toBe('number');
  });
});

describe('GET /v1/devices', () => {
  it('rejects a missing token with 401', async () => {
    const res = await fetch(`${base}/v1/devices`);
    expect(res.status).toBe(401);
  });

  it('rejects an unknown token with 401', async () => {
    const res = await fetch(`${base}/v1/devices`, { headers: { authorization: 'Bearer nope' } });
    expect(res.status).toBe(401);
  });

  it('lists non-revoked devices of my shop', async () => {
    const res = await fetch(`${base}/v1/devices`, { headers: { authorization: `Bearer ${TOKEN}` } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ devices: [{ id: 'd000000001', name: 'Counter 1', isSimulator: false }] });
  });
});

describe('unknown routes', () => {
  it('return 404 JSON', async () => {
    const res = await fetch(`${base}/nope`);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: 'NOT_FOUND', message: 'Not found' } });
  });
});
