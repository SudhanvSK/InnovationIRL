// Admin routes: POST /admin/shops (B2), revoke (B7), scenario runner (B12).
import { Router, type Response } from 'express';
import { z } from 'zod';
import { apiError, uuidv7 } from '@khata/core';
import { hashSecret, requireAdmin } from '../auth';
import type { Config } from '../config';
import type { ServerDb } from '../db/db';
import { publish } from '../events';
import { log } from '../log';

const CreateShopBody = z.object({
  code: z.string().regex(/^[A-Z0-9-]{3,20}$/),
  name: z.string().trim().min(1).max(60),
  joinSecret: z.string().min(4).max(64),
  allowSimulation: z.boolean().optional(),
});

function notYet(res: Response, task: string): void {
  res.status(501).json(apiError('INTERNAL', `Not implemented yet (${task})`));
}

type DeviceRow = { id: string; shop_id: string; name: string };

export function adminRouter(db: ServerDb, config: Config): Router {
  const r = Router();
  const adminGuard = requireAdmin(config);

  r.post('/admin/shops', adminGuard, (req, res) => {
    const parsed = CreateShopBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(apiError('BAD_REQUEST', z.prettifyError(parsed.error)));
      return;
    }
    const { code, name, joinSecret, allowSimulation } = parsed.data;
    const existing = db.get<{ id: string }>('SELECT id FROM shops WHERE code = ?', [code]);
    if (existing) {
      res.status(400).json(apiError('BAD_REQUEST', 'code exists'));
      return;
    }
    const now = Date.now();
    const id = uuidv7(now);
    const joinSecretHash = hashSecret(joinSecret);
    db.run('INSERT INTO shops (id, code, name, join_secret_hash, allow_simulation, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
      id,
      code,
      name,
      joinSecretHash,
      allowSimulation === false ? 0 : 1,
      now,
    ]);
    log.info('shop_created', { shopId: id, code });
    res.status(201).json({ id, code, name });
  });

  r.post('/admin/devices/:id/revoke', adminGuard, (req, res) => {
    const dev = db.get<DeviceRow>('SELECT id, shop_id, name FROM devices WHERE id = ?', [req.params.id]);
    if (!dev) {
      res.status(404).json(apiError('NOT_FOUND', 'Device not found'));
      return;
    }
    const now = Date.now();
    db.run('UPDATE devices SET revoked_at = ? WHERE id = ?', [now, dev.id]);
    publish({ kind: 'device', shopId: dev.shop_id, deviceId: dev.id, deviceName: dev.name, event: 'revoked', at: now });
    log.info('device_revoked', { shopId: dev.shop_id, deviceId: dev.id });
    res.json({ ok: true, id: dev.id, revokedAt: now });
  });

  r.post('/admin/scenarios/run', (_req, res) => notYet(res, 'B12'));
  return r;
}
