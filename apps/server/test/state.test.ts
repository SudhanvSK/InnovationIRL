import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildOp, formatHlc, StateSummary, uuidv7 } from '@khata/core';
import { createApp } from '../src/app';
import { loadConfig } from '../src/config';
import { openServerDb, type ServerDb } from '../src/db/db';

const ADMIN_KEY = 'state-test-admin';
let db: ServerDb;
let server: Server;
let base: string;

beforeAll(async () => {
  db = openServerDb(':memory:');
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

describe('GET /v1/state/summary', () => {
  it('requires device authentication', async () => {
    const res = await fetch(`${base}/v1/state/summary`);
    expect(res.status).toBe(401);
  });

  it('returns a valid StateSummary with maxSeq 0 for a fresh shop and updates after ops', async () => {
    const shopRes = await fetch(`${base}/admin/shops`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-admin-key': ADMIN_KEY },
      body: JSON.stringify({ code: 'STATE1', name: 'Fresh Shop', joinSecret: 'secret123' }),
    });
    expect(shopRes.status).toBe(201);
    const shop = (await shopRes.json()) as { id: string; code: string; name: string };

    const deviceId = 'd000000011';
    const regRes = await fetch(`${base}/v1/devices/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        shopCode: 'STATE1',
        joinSecret: 'secret123',
        deviceId,
        deviceName: 'Counter 1',
      }),
    });
    expect(regRes.status).toBe(200);
    const { deviceToken } = (await regRes.json()) as { deviceToken: string };

    const res1 = await fetch(`${base}/v1/state/summary`, {
      headers: { authorization: `Bearer ${deviceToken}` },
    });
    expect(res1.status).toBe(200);
    const body1 = await res1.json();
    const parsed1 = StateSummary.safeParse(body1);
    expect(parsed1.success).toBe(true);
    if (!parsed1.success) return;

    expect(parsed1.data.shopId).toBe(shop.id);
    expect(parsed1.data.shopName).toBe('Fresh Shop');
    expect(parsed1.data.maxSeq).toBe(0);
    expect(parsed1.data.counts.ops).toBe(0);
    expect(parsed1.data.counts.customers).toBe(0);
    expect(parsed1.data.devices).toHaveLength(1);
    expect(parsed1.data.devices[0]?.id).toBe(deviceId);

    const now = Date.now();
    const op = buildOp(
      'customer.create',
      {
        customerId: uuidv7(now),
        name: 'Ramesh',
        phone: '9000000001',
        note: null,
        creditLimitPaise: null,
      },
      { deviceId, hlc: formatHlc(now, 0, deviceId), wallTime: now, knownSeq: 0 },
    );
    const pushRes = await fetch(`${base}/v1/sync/push`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${deviceToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        batchId: uuidv7(now),
        deviceId,
        sentAt: now,
        ops: [op],
      }),
    });
    expect(pushRes.status).toBe(200);

    const res2 = await fetch(`${base}/v1/state/summary`, {
      headers: { authorization: `Bearer ${deviceToken}` },
    });
    expect(res2.status).toBe(200);
    const body2 = await res2.json();
    const parsed2 = StateSummary.safeParse(body2);
    expect(parsed2.success).toBe(true);
    if (!parsed2.success) return;

    expect(parsed2.data.maxSeq).toBe(1);
    expect(parsed2.data.counts.ops).toBe(1);
    expect(parsed2.data.counts.customers).toBe(1);
    expect(parsed2.data.checksum.atSeq).toBe(1);
  });
});
