// GOLDEN: device authentication middleware. Header `Authorization: Bearer <deviceToken>`.
// The server stores only sha256(token). Track B adds requireAdmin, hashSecret, verifySecret in B2.
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { apiError, sha256Hex } from '@khata/core';
import type { ServerDb } from './db/db';

export type DeviceAuth = { deviceId: string; shopId: string };

type DeviceRow = { id: string; shop_id: string; revoked_at: number | null };

export function requireDevice(db: ServerDb): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const header = req.get('authorization') ?? '';
    const match = /^Bearer\s+(\S+)$/i.exec(header);
    if (!match?.[1]) {
      res.status(401).json(apiError('UNAUTHORIZED', 'Missing device token'));
      return;
    }
    const row = db.get<DeviceRow>('SELECT id, shop_id, revoked_at FROM devices WHERE token_hash = ?', [sha256Hex(match[1])]);
    if (!row) {
      res.status(401).json(apiError('UNAUTHORIZED', 'Unknown device token'));
      return;
    }
    if (row.revoked_at !== null) {
      res.status(403).json(apiError('FORBIDDEN', 'This device was revoked'));
      return;
    }
    db.run('UPDATE devices SET last_seen_at = ? WHERE id = ?', [Date.now(), row.id]);
    const auth: DeviceAuth = { deviceId: row.id, shopId: row.shop_id };
    res.locals.auth = auth;
    next();
  };
}

/** Read the auth set by requireDevice (use only in routes mounted after it). */
export function getAuth(res: Response): DeviceAuth {
  return res.locals.auth as DeviceAuth;
}
