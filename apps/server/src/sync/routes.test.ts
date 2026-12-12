// The sync routes through the real app (port 0, in-memory DB), like the golden test/devices.test.ts.
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PullResponse, PushResponse, uuidv7 } from '@khata/core';
import { createApp } from '../app';
import { loadConfig } from '../config';
import type { ServerDb } from '../db/db';
import { buildStateSummary } from './shopState';
import { addDevice, addShop, opMaker, testDb } from './testkit';

const S = 'shop-1';
const A = 'da00000001';
const B = 'db00000001';
let db: ServerDb;
let server: Server;
let base: string;
let tokenA: string;
let tokenB: string;

beforeAll(async () => {
  db = testDb();
  addShop(db, S, 'T1');
  tokenA = addDevice(db, S, A, 'Counter A');
  tokenB = addDevice(db, S, B, 'Counter B');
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

const post = (token: string | null, body: unknown) =>
  fetch(`${base}/v1/sync/push`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });

describe('sync routes', () => {
  it('need a device token', async () => {
    expect((await post(null, {})).status).toBe(401);
    expect((await fetch(`${base}/v1/sync/pull`)).status).toBe(401);
  });

  it('push on one device, pull on the other, same checksum as the server summary', async () => {
    const a = opMaker(A);
    const c = a.customer('Ravi');
    const p = a.product();
    const ops = [c, p, a.sale(c.payload.customerId, p.payload.productId)];
    const res = await post(tokenA, { batchId: uuidv7(Date.now()), deviceId: A, sentAt: Date.now(), ops });
    expect(res.status).toBe(200);
    const pushed = PushResponse.parse(await res.json());
    expect(pushed.results.map((r) => r.status)).toEqual(['applied', 'applied', 'applied']);

    const pr = await fetch(`${base}/v1/sync/pull?after=0&limit=2`, { headers: { authorization: `Bearer ${tokenB}` } });
    expect(pr.status).toBe(200);
    const page1 = PullResponse.parse(await pr.json());
    expect(page1).toMatchObject({ nextAfter: 2, hasMore: true, checksum: null });
    const pr2 = await fetch(`${base}/v1/sync/pull?after=${page1.nextAfter}&limit=2`, { headers: { authorization: `Bearer ${tokenB}` } });
    const page2 = PullResponse.parse(await pr2.json());
    expect(page2.ops.map((o) => o.op.opId)).toEqual([ops[2]!.opId]);
    expect(page2.checksum).toEqual(buildStateSummary(db, S).checksum);
  });

  it('answers 400 for a bad push body and a bad cursor', async () => {
    const res = await post(tokenA, { batchId: 'x', deviceId: A, sentAt: 1, ops: [] });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: 'BAD_REQUEST' } });
    const pr = await fetch(`${base}/v1/sync/pull?after=-5`, { headers: { authorization: `Bearer ${tokenB}` } });
    expect(pr.status).toBe(400);
  });

  it('answers 400, not 500, for a body that is not JSON', async () => {
    const res = await fetch(`${base}/v1/sync/push`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${tokenA}` },
      body: '{"ops": not json',
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: 'BAD_REQUEST', message: 'Invalid request body' } });
  });
});
