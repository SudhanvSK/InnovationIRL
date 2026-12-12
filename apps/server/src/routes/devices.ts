// Device routes: POST /v1/devices/register and GET /v1/devices.
import { randomBytes } from 'node:crypto';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { apiError, maskName, RegisterRequest, sha256Hex, type DeviceInfo, type RegisterResponse } from '@khata/core';
import { getAuth, requireDevice, safeEqualStrings, verifySecret } from '../auth';
import type { Config } from '../config';
import type { ServerDb } from '../db/db';
import { getServerEpoch } from '../db/schema';
import { publish } from '../events';
import { log } from '../log';
import { rateLimit } from '../rateLimit';

type DeviceRow = { id: string; name: string; is_simulator: number };
type ShopRow = { id: string; code: string; name: string; join_secret_hash: string };

export function listShopDevices(db: ServerDb, shopId: string): DeviceInfo[] {
  const rows = db.all<DeviceRow>('SELECT id, name, is_simulator FROM devices WHERE shop_id = ? AND revoked_at IS NULL ORDER BY created_at, id', [shopId]);
  return rows.map((r) => ({ id: r.id, name: r.name, isSimulator: r.is_simulator === 1 }));
}

export function devicesRouter(db: ServerDb, config?: Config): Router {
  const r = Router();
  const registerLimiter = rateLimit({ windowMs: 600_000, max: 10, key: (req) => req.ip ?? 'x' });
  // A6: the scenario runner registers about 25 throwaway devices per run from one IP. A request that carries the
  // right x-admin-key skips the limit (the admin can create shops anyway); every other request is limited as before.
  const limitRegister: RequestHandler = (req, res, next) => {
    if (config && safeEqualStrings(req.get('x-admin-key') ?? '', config.adminKey)) {
      next();
      return;
    }
    registerLimiter(req, res, next);
  };

  r.post('/v1/devices/register', limitRegister, (req, res) => {
    const parsed = RegisterRequest.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(apiError('BAD_REQUEST', z.prettifyError(parsed.error)));
      return;
    }
    const { shopCode, joinSecret, deviceId, deviceName } = parsed.data;
    const shop = db.get<ShopRow>('SELECT id, code, name, join_secret_hash FROM shops WHERE code = ?', [shopCode]);
    if (!shop) {
      res.status(404).json(apiError('SHOP_NOT_FOUND', 'Shop not found'));
      return;
    }
    if (!verifySecret(joinSecret, shop.join_secret_hash)) {
      res.status(401).json(apiError('BAD_JOIN_SECRET', 'Invalid join secret'));
      return;
    }
    const existing = db.get<{ shop_id: string }>('SELECT shop_id FROM devices WHERE id = ?', [deviceId]);
    if (existing && existing.shop_id !== shop.id) {
      res.status(403).json(apiError('FORBIDDEN', 'Device belongs to another shop'));
      return;
    }

    const deviceToken = randomBytes(32).toString('base64url');
    const tokenHash = sha256Hex(deviceToken);
    const now = Date.now();

    db.tx(() => {
      db.run(
        'INSERT INTO devices (id, shop_id, name, token_hash, is_simulator, created_at) VALUES (?,?,?,?,0,?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, token_hash = excluded.token_hash, revoked_at = NULL',
        [deviceId, shop.id, deviceName, tokenHash, now],
      );
      db.run('INSERT INTO sync_events (shop_id, device_id, at, kind, detail) VALUES (?, ?, ?, ?, ?)', [
        shop.id,
        deviceId,
        now,
        'device_registered',
        JSON.stringify({ deviceName: maskName(deviceName) }),
      ]);
    });

    publish({ kind: 'device', shopId: shop.id, deviceId, deviceName, event: 'registered', at: now });
    log.info('device_registered', { shopId: shop.id, deviceId });

    const body: RegisterResponse = {
      deviceToken,
      shop: { id: shop.id, code: shop.code, name: shop.name },
      serverEpoch: getServerEpoch(db),
      serverTime: Date.now(),
      devices: listShopDevices(db, shop.id),
    };
    res.json(body);
  });

  r.get('/v1/devices', requireDevice(db), (_req, res) => {
    const { shopId } = getAuth(res);
    res.json({ devices: listShopDevices(db, shopId) });
  });
  return r;
}
