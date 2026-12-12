// Simulator route: POST /v1/dev/simulate (Task B7).
import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import {
  apiError,
  buildOp,
  formatHlc,
  LIMITS,
  lineTotalOf,
  sha256Hex,
  SimulateRequest,
  uuidv7,
  WALKIN_CUSTOMER_ID,
  type CustomerState,
  type EntryState,
  type Op,
  type ProductState,
  type ShopState,
  type SimulateResponse,
} from '@khata/core';
import { getAuth, requireDevice } from '../auth';
import type { Config } from '../config';
import type { ServerDb } from '../db/db';
import { publish } from '../events';
import { log } from '../log';
import { processOps } from '../sync/push';
import { getShopState } from '../sync/shopState';

function simulatorDeviceId(shopId: string): string {
  return 'dsim' + sha256Hex(shopId).replace(/[^0-9a-z]/g, '').slice(0, 6);
}

function ensureSimulatorDevice(db: ServerDb, shopId: string, simId: string, now: number): void {
  const tokenHash = sha256Hex(randomBytes(32).toString('hex'));
  const r = db.run(
    'INSERT OR IGNORE INTO devices (id, shop_id, name, token_hash, is_simulator, created_at) VALUES (?, ?, ?, ?, 1, ?)',
    [simId, shopId, 'Counter SIM', tokenHash, now],
  );
  if (r.changes > 0) {
    publish({ kind: 'device', shopId, deviceId: simId, deviceName: 'Counter SIM', event: 'registered', at: now });
  }
}

function findCustomer(state: ShopState, customerId?: string): CustomerState | null {
  if (customerId) return state.customers.get(customerId) ?? null;
  for (const c of state.customers.values()) {
    if (c.id !== WALKIN_CUSTOMER_ID && !c.archived && c.mergedIntoId === null) return c;
  }
  return null;
}

function findProduct(state: ShopState, productId?: string): ProductState | null {
  if (productId) {
    const p = state.products.get(productId);
    return p && !p.archived ? p : null;
  }
  for (const p of state.products.values()) {
    if (!p.archived) return p;
  }
  return null;
}

function latestActiveEntry(state: ShopState, customerId: string, kind?: 'payment'): EntryState | null {
  let latest: EntryState | null = null;
  for (const e of state.entries.values()) {
    if (e.customerId !== customerId || e.status !== 'active') continue;
    if (kind && e.kind !== kind) continue;
    if (!latest || e.hlc > latest.hlc) latest = e;
  }
  return latest;
}

function buildSimulatedOps(
  req: SimulateRequest,
  state: ShopState,
  simId: string,
  knownSeq: number,
  now: number,
): { ok: true; ops: Op[]; message: string } | { ok: false; message: string } {
  const env = (counter: number) => ({ deviceId: simId, hlc: formatHlc(now, counter, simId), wallTime: now, knownSeq });

  switch (req.kind) {
    case 'edit_customer_phone': {
      const customer = findCustomer(state, req.customerId);
      if (!customer) return { ok: false, message: 'Customer not found' };
      const phone = req.phone ?? '9000099999';
      const op = buildOp('customer.update', { customerId: customer.id, set: { phone }, prev: { phone: customer.phone } }, env(0));
      return { ok: true, ops: [op], message: 'Counter SIM: updated customer phone' };
    }
    case 'add_sale': {
      const customer = findCustomer(state, req.customerId);
      if (!customer) return { ok: false, message: 'Customer not found' };
      const product = findProduct(state, req.productId);
      if (!product) return { ok: false, message: 'No active product found' };
      const unitPricePaise = req.amountPaise && req.amountPaise <= LIMITS.maxUnitPricePaise ? req.amountPaise : product.pricePaise;
      const lineTotalPaise = lineTotalOf(1000, unitPricePaise);
      const balanceBeforePaise = state.balances.get(customer.id) ?? 0;
      const op = buildOp(
        'sale.create',
        {
          entryId: uuidv7(now),
          customerId: customer.id,
          balanceBeforePaise,
          lines: [{ productId: product.id, name: product.name, unit: product.unit, qtyMilli: 1000, unitPricePaise, lineTotalPaise }],
          totalPaise: lineTotalPaise,
          note: 'Simulated counter',
        },
        env(0),
      );
      return { ok: true, ops: [op], message: 'Counter SIM: added sale' };
    }
    case 'duplicate_payment': {
      const customer = findCustomer(state, req.customerId);
      if (!customer) return { ok: false, message: 'Customer not found' };
      const latestPayment = latestActiveEntry(state, customer.id, 'payment');
      const amountPaise = req.amountPaise ?? (latestPayment ? Math.abs(latestPayment.amountPaise) : 0);
      if (amountPaise <= 0) return { ok: false, message: 'No active payment found for customer' };
      const balanceBeforePaise = state.balances.get(customer.id) ?? 0;
      const op = buildOp(
        'payment.create',
        {
          entryId: uuidv7(now),
          customerId: customer.id,
          balanceBeforePaise,
          amountPaise,
          method: 'cash',
          note: 'Simulated counter',
        },
        env(0),
      );
      return { ok: true, ops: [op], message: 'Counter SIM: recorded payment' };
    }
    case 'sell_product': {
      const product = findProduct(state, req.productId);
      if (!product) return { ok: false, message: 'No active product found' };
      const unitPricePaise = product.pricePaise;
      const totalPaise = lineTotalOf(1000, unitPricePaise);
      const walkinBefore = state.balances.get(WALKIN_CUSTOMER_ID) ?? 0;
      const saleOp = buildOp(
        'sale.create',
        {
          entryId: uuidv7(now),
          customerId: WALKIN_CUSTOMER_ID,
          balanceBeforePaise: walkinBefore,
          lines: [{ productId: product.id, name: product.name, unit: product.unit, qtyMilli: 1000, unitPricePaise, lineTotalPaise: totalPaise }],
          totalPaise,
          note: 'Simulated counter',
        },
        env(0),
      );
      const payOp = buildOp(
        'payment.create',
        {
          entryId: uuidv7(now),
          customerId: WALKIN_CUSTOMER_ID,
          balanceBeforePaise: walkinBefore + totalPaise,
          amountPaise: totalPaise,
          method: 'cash',
          note: 'Simulated counter',
        },
        env(1),
      );
      return { ok: true, ops: [saleOp, payOp], message: 'Counter SIM: sold 1 unit to walk-in' };
    }
    case 'void_last_entry': {
      const customer = findCustomer(state, req.customerId);
      if (!customer) return { ok: false, message: 'Customer not found' };
      const target = latestActiveEntry(state, customer.id);
      if (!target) return { ok: false, message: 'No active entry found for customer' };
      const op = buildOp(
        'entry.void',
        { targetEntryId: target.id, customerId: customer.id, reason: 'Simulated counter' },
        env(0),
      );
      return { ok: true, ops: [op], message: 'Counter SIM: voided last entry' };
    }
  }
}

export function simulateRouter(db: ServerDb, config: Config): Router {
  const r = Router();

  r.post('/v1/dev/simulate', requireDevice(db), (req, res) => {
    if (!config.allowSimulation) {
      res.status(403).json(apiError('FORBIDDEN', 'Simulation is disabled'));
      return;
    }
    const { shopId } = getAuth(res);
    const shop = db.get<{ allow_simulation: number }>('SELECT allow_simulation FROM shops WHERE id = ?', [shopId]);
    if (!shop || shop.allow_simulation === 0) {
      res.status(403).json(apiError('FORBIDDEN', 'Simulation disabled for this shop'));
      return;
    }

    const parsed = SimulateRequest.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(apiError('BAD_REQUEST', z.prettifyError(parsed.error)));
      return;
    }

    const now = Date.now();
    const simId = simulatorDeviceId(shopId);
    ensureSimulatorDevice(db, shopId, simId, now);

    const rt = getShopState(db, shopId);
    const { state } = rt.fold();
    const built = buildSimulatedOps(parsed.data, state, simId, rt.maxSeq, now);
    if (!built.ok) {
      res.status(400).json(apiError('BAD_REQUEST', built.message));
      return;
    }

    const results = processOps(db, shopId, simId, built.ops, uuidv7(now));
    const rejected = results.find((x) => x.status === 'rejected');
    if (rejected) {
      res.status(400).json(apiError('BAD_REQUEST', rejected.error?.message ?? 'Simulated op rejected'));
      return;
    }

    log.info('dev_simulated', { shopId, kind: parsed.data.kind, opCount: built.ops.length });
    const body: SimulateResponse = {
      opIds: built.ops.map((o) => o.opId),
      message: built.message,
    };
    res.json(body);
  });

  return r;
}
