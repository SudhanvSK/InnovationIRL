// Device and admin authentication middleware + secret hashing.
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { apiError, sha256Hex } from '@khata/core';
import type { Config } from './config';
import type { ServerDb } from './db/db';
import { hasConsoleSession } from './routes/console';

export type DeviceAuth = { deviceId: string; shopId: string };

type DeviceRow = { id: string; shop_id: string; revoked_at: number | null };

export function hashSecret(secret: string): string {
  const saltHex = randomBytes(16).toString('hex');
  const derived = scryptSync(secret, saltHex, 32).toString('hex');
  return `scrypt$${saltHex}$${derived}`;
}

export function verifySecret(secret: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, saltHex, hashHex] = parts;
  if (!saltHex || !hashHex || !/^[0-9a-f]+$/i.test(saltHex) || !/^[0-9a-f]+$/i.test(hashHex)) return false;
  const expected = Buffer.from(hashHex, 'hex');
  if (expected.length !== 32) return false;
  const actual = scryptSync(secret, saltHex, 32);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return bufA.length > 0 && bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

export function requireAdmin(config: Config): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.get('x-admin-key') ?? '';
    if (safeEqualStrings(key, config.adminKey) || hasConsoleSession(req)) {
      next();
      return;
    }
    res.status(401).json(apiError('UNAUTHORIZED', 'Missing or invalid admin key'));
  };
}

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
