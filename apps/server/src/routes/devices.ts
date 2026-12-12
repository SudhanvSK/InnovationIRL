// GOLDEN: an authenticated route. GET /v1/devices lists the non-revoked devices of the caller's shop.
// POST /v1/devices/register is Track B's task B2 (501 until then).
import { Router } from 'express';
import { apiError, type DeviceInfo } from '@khata/core';
import { getAuth, requireDevice } from '../auth';
import type { ServerDb } from '../db/db';

type DeviceRow = { id: string; name: string; is_simulator: number };

export function listShopDevices(db: ServerDb, shopId: string): DeviceInfo[] {
  const rows = db.all<DeviceRow>('SELECT id, name, is_simulator FROM devices WHERE shop_id = ? AND revoked_at IS NULL ORDER BY created_at, id', [shopId]);
  return rows.map((r) => ({ id: r.id, name: r.name, isSimulator: r.is_simulator === 1 }));
}

export function devicesRouter(db: ServerDb): Router {
  const r = Router();
  r.post('/v1/devices/register', (_req, res) => {
    res.status(501).json(apiError('INTERNAL', 'Not implemented yet (B2)'));
  });
  r.get('/v1/devices', requireDevice(db), (_req, res) => {
    const { shopId } = getAuth(res);
    res.json({ devices: listShopDevices(db, shopId) });
  });
  return r;
}
