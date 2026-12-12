import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildOp, formatHlc, SimulateResponse, uuidv7, type ConsoleEvent } from '@khata/core';
import { createApp } from '../src/app';
import { loadConfig } from '../src/config';
import { openServerDb } from '../src/db/db';
import { subscribe } from '../src/events';
import { processOps } from '../src/sync/push';
import { getShopState } from '../src/sync/shopState';

const ADMIN_KEY = 'sim-test-admin';

async function startServer(allowSimulation = true) {
  const db = openServerDb(':memory:');
  const config = loadConfig({
    NODE_ENV: 'test',
    ADMIN_KEY,
    ALLOW_SIMULATION: allowSimulation ? 'true' : 'false',
  });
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

describe('POST /admin/devices/:id/revoke', () => {
  let ctx: Awaited<ReturnType<typeof startServer>>;

  beforeAll(async () => {
    ctx = await startServer(true);
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('requires admin, returns 404 for missing device, revokes device, publishes event, and causes 403 on requireDevice', async () => {
    const unauth = await fetch(`${ctx.base}/admin/devices/d000000001/revoke`, { method: 'POST' });
    expect(unauth.status).toBe(401);

    const missing = await fetch(`${ctx.base}/admin/devices/d000000999/revoke`, {
      method: 'POST',
      headers: { 'x-admin-key': ADMIN_KEY },
    });
    expect(missing.status).toBe(404);

    const shopRes = await fetch(`${ctx.base}/admin/shops`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-admin-key': ADMIN_KEY },
      body: JSON.stringify({ code: 'REV1', name: 'Revoke Shop', joinSecret: 'secret123' }),
    });
    const shop = (await shopRes.json()) as { id: string };

    const deviceId = 'd000000021';
    const regRes = await fetch(`${ctx.base}/v1/devices/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ shopCode: 'REV1', joinSecret: 'secret123', deviceId, deviceName: 'Counter 1' }),
    });
    const { deviceToken } = (await regRes.json()) as { deviceToken: string };

    const seen: ConsoleEvent[] = [];
    const unsub = subscribe(shop.id, (e) => seen.push(e));
    const revokeRes = await fetch(`${ctx.base}/admin/devices/${deviceId}/revoke`, {
      method: 'POST',
      headers: { 'x-admin-key': ADMIN_KEY },
    });
    unsub();

    expect(revokeRes.status).toBe(200);
    expect(seen.some((e) => e.kind === 'device' && e.deviceId === deviceId && e.event === 'revoked')).toBe(true);

    const afterRes = await fetch(`${ctx.base}/v1/devices`, {
      headers: { authorization: `Bearer ${deviceToken}` },
    });
    expect(afterRes.status).toBe(403);
  });
});

describe('POST /v1/dev/simulate', () => {
  let ctx: Awaited<ReturnType<typeof startServer>>;
  let shopId: string;
  let deviceToken: string;
  let customerId: string;
  let productId: string;

  beforeAll(async () => {
    ctx = await startServer(true);
    const shopRes = await fetch(`${ctx.base}/admin/shops`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-admin-key': ADMIN_KEY },
      body: JSON.stringify({ code: 'SIM1', name: 'Sim Shop', joinSecret: 'secret123' }),
    });
    shopId = ((await shopRes.json()) as { id: string }).id;

    const deviceId = 'd000000031';
    const regRes = await fetch(`${ctx.base}/v1/devices/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ shopCode: 'SIM1', joinSecret: 'secret123', deviceId, deviceName: 'Counter 1' }),
    });
    deviceToken = ((await regRes.json()) as { deviceToken: string }).deviceToken;

    const now = Date.now();
    customerId = uuidv7(now);
    productId = uuidv7(now);
    const paymentId = uuidv7(now);
    const ops = [
      buildOp(
        'customer.create',
        { customerId, name: 'Suresh', phone: '9000000001', note: null, creditLimitPaise: null },
        { deviceId, hlc: formatHlc(now, 0, deviceId), wallTime: now, knownSeq: 0 },
      ),
      buildOp(
        'product.create',
        { productId, name: 'Rice 1kg', unit: 'kg', pricePaise: 6000, lowStockMilli: 5000, category: 'Grains', openingStockMilli: 20000 },
        { deviceId, hlc: formatHlc(now, 1, deviceId), wallTime: now, knownSeq: 0 },
      ),
      buildOp(
        'payment.create',
        { entryId: paymentId, customerId, balanceBeforePaise: 0, amountPaise: 15000, method: 'cash', note: 'Initial' },
        { deviceId, hlc: formatHlc(now, 2, deviceId), wallTime: now, knownSeq: 0 },
      ),
    ];
    const results = processOps(ctx.db, shopId, deviceId, ops, uuidv7(now));
    expect(results.every((r) => r.status === 'applied')).toBe(true);
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('rejects unauthenticated or malformed requests', async () => {
    const unauth = await fetch(`${ctx.base}/v1/dev/simulate`, { method: 'POST' });
    expect(unauth.status).toBe(401);

    const badBody = await fetch(`${ctx.base}/v1/dev/simulate`, {
      method: 'POST',
      headers: { authorization: `Bearer ${deviceToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'nope' }),
    });
    expect(badBody.status).toBe(400);
  });

  it('executes edit_customer_phone and stores an op authored by the simulator device', async () => {
    const res = await fetch(`${ctx.base}/v1/dev/simulate`, {
      method: 'POST',
      headers: { authorization: `Bearer ${deviceToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'edit_customer_phone', customerId, phone: '9000099999' }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    const parsed = SimulateResponse.safeParse(body);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.opIds).toHaveLength(1);

    const simRow = ctx.db.get<{ device_id: string; type: string }>('SELECT device_id, type FROM ops WHERE shop_id = ? AND op_id = ?', [
      shopId,
      parsed.data.opIds[0]!,
    ]);
    expect(simRow?.device_id.startsWith('dsim')).toBe(true);
    expect(simRow?.type).toBe('customer.update');

    const devRow = ctx.db.get<{ is_simulator: number }>('SELECT is_simulator FROM devices WHERE id = ?', [simRow!.device_id]);
    expect(devRow?.is_simulator).toBe(1);
    expect(getShopState(ctx.db, shopId).fold().state.customers.get(customerId)?.phone).toBe('9000099999');
  });

  it('supports add_sale, duplicate_payment, sell_product, and void_last_entry', async () => {
    const saleRes = await fetch(`${ctx.base}/v1/dev/simulate`, {
      method: 'POST',
      headers: { authorization: `Bearer ${deviceToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'add_sale', customerId, amountPaise: 30000 }),
    });
    expect(saleRes.status).toBe(200);

    const dupPayRes = await fetch(`${ctx.base}/v1/dev/simulate`, {
      method: 'POST',
      headers: { authorization: `Bearer ${deviceToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'duplicate_payment', customerId }),
    });
    expect(dupPayRes.status).toBe(200);

    const sellRes = await fetch(`${ctx.base}/v1/dev/simulate`, {
      method: 'POST',
      headers: { authorization: `Bearer ${deviceToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'sell_product', productId }),
    });
    expect(sellRes.status).toBe(200);
    const sellBody = (await sellRes.json()) as { opIds: string[] };
    expect(sellBody.opIds).toHaveLength(2);

    const voidRes = await fetch(`${ctx.base}/v1/dev/simulate`, {
      method: 'POST',
      headers: { authorization: `Bearer ${deviceToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'void_last_entry', customerId }),
    });
    expect(voidRes.status).toBe(200);
  });

  it('returns 400 when target customer does not exist and 403 when shop disables simulation', async () => {
    const missingCust = await fetch(`${ctx.base}/v1/dev/simulate`, {
      method: 'POST',
      headers: { authorization: `Bearer ${deviceToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'edit_customer_phone', customerId: uuidv7(Date.now()) }),
    });
    expect(missingCust.status).toBe(400);

    const noSimShop = await fetch(`${ctx.base}/admin/shops`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-admin-key': ADMIN_KEY },
      body: JSON.stringify({ code: 'NOSIM', name: 'No Sim', joinSecret: 'secret123', allowSimulation: false }),
    });
    expect(noSimShop.status).toBe(201);
    const regNoSim = await fetch(`${ctx.base}/v1/devices/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ shopCode: 'NOSIM', joinSecret: 'secret123', deviceId: 'd000000032', deviceName: 'Counter 2' }),
    });
    const noSimTok = ((await regNoSim.json()) as { deviceToken: string }).deviceToken;

    const disabledRes = await fetch(`${ctx.base}/v1/dev/simulate`, {
      method: 'POST',
      headers: { authorization: `Bearer ${noSimTok}`, 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'sell_product' }),
    });
    expect(disabledRes.status).toBe(403);
  });
});

describe('POST /v1/dev/simulate when ALLOW_SIMULATION=false', () => {
  let ctx: Awaited<ReturnType<typeof startServer>>;
  let token: string;

  beforeAll(async () => {
    ctx = await startServer(false);
    await fetch(`${ctx.base}/admin/shops`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-admin-key': ADMIN_KEY },
      body: JSON.stringify({ code: 'SIMOFF', name: 'Sim Off', joinSecret: 'secret123' }),
    });
    const regRes = await fetch(`${ctx.base}/v1/devices/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ shopCode: 'SIMOFF', joinSecret: 'secret123', deviceId: 'd000000041', deviceName: 'Counter 1' }),
    });
    token = ((await regRes.json()) as { deviceToken: string }).deviceToken;
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('returns 403 FORBIDDEN', async () => {
    const res = await fetch(`${ctx.base}/v1/dev/simulate`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'sell_product' }),
    });
    expect(res.status).toBe(403);
  });
});
