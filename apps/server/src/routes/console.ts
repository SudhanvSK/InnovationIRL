// Console routes: static UI, session login, shops API, SSE stream, and dev test-event trigger.
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import express, { Router, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import { z } from 'zod';
import { apiError, type ConsoleEvent } from '@khata/core';
import { requireAdmin, safeEqualStrings } from '../auth';
import type { Config } from '../config';
import type { ServerDb } from '../db/db';
import { publish, recent, subscribe } from '../events';
import { buildStateSummary } from '../sync/shopState';

const COOKIE_NAME = 'ks_console';
const SESSION_TTL_MS = 12 * 3600_000;
const sessions = new Map<string, number>();

const LoginBody = z.object({ adminKey: z.string() });
const TestEventBody = z.object({ shopCode: z.string().optional() }).optional();

function parseCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key !== name) continue;
    try {
      return decodeURIComponent(part.slice(idx + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

export function hasConsoleSession(req: Request): boolean {
  const token = parseCookie(req.headers.cookie, COOKIE_NAME);
  if (!token) return false;
  const expiresAt = sessions.get(token);
  if (!expiresAt) return false;
  if (Date.now() >= expiresAt) {
    sessions.delete(token);
    return false;
  }
  return true;
}

export function requireConsole(): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    if (hasConsoleSession(req)) {
      next();
      return;
    }
    res.status(401).json(apiError('UNAUTHORIZED', 'Console login required'));
  };
}

type ShopSummaryRow = { id: string; code: string; name: string; deviceCount: number; opCount: number };
type ConsoleDeviceRow = {
  id: string;
  name: string;
  is_simulator: number;
  last_seen_at: number | null;
  revoked_at: number | null;
  created_at: number;
};

export function consoleRouter(db: ServerDb, config: Config): Router {
  const r = Router();
  const publicDir = join(__dirname, '..', '..', 'public');
  const consoleGuard = requireConsole();

  r.get('/console', (_req, res) => {
    res.sendFile(join(publicDir, 'console.html'));
  });
  r.use('/console', express.static(publicDir, { index: 'console.html', redirect: false }));

  r.post('/console/login', (req, res) => {
    const parsed = LoginBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(apiError('BAD_REQUEST', z.prettifyError(parsed.error)));
      return;
    }
    if (!safeEqualStrings(parsed.data.adminKey, config.adminKey)) {
      res.status(401).json(apiError('UNAUTHORIZED', 'Invalid admin key'));
      return;
    }
    const token = randomBytes(24).toString('base64url');
    sessions.set(token, Date.now() + SESSION_TTL_MS);
    res.cookie(COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: req.secure || req.get('x-forwarded-proto') === 'https',
      maxAge: SESSION_TTL_MS,
    });
    res.json({ ok: true });
  });

  r.get('/console/api/shops', consoleGuard, (_req, res) => {
    const rows = db.all<ShopSummaryRow>(
      `SELECT s.id, s.code, s.name,
        (SELECT COUNT(*) FROM devices d WHERE d.shop_id = s.id AND d.revoked_at IS NULL) AS deviceCount,
        (SELECT COUNT(*) FROM ops o WHERE o.shop_id = s.id) AS opCount
      FROM shops s
      ORDER BY s.created_at, s.code`,
    );
    res.json(rows);
  });

  r.get('/console/api/devices', consoleGuard, (req, res) => {
    const shopCode = typeof req.query.shop === 'string' ? req.query.shop : '';
    const shop = db.get<{ id: string }>('SELECT id FROM shops WHERE code = ?', [shopCode]);
    if (!shop) {
      res.status(404).json(apiError('SHOP_NOT_FOUND', 'Shop not found'));
      return;
    }
    const rows = db.all<ConsoleDeviceRow>(
      'SELECT id, name, is_simulator, last_seen_at, revoked_at, created_at FROM devices WHERE shop_id = ? ORDER BY created_at, id',
      [shop.id],
    );
    res.json(
      rows.map((d) => ({
        id: d.id,
        name: d.name,
        is_simulator: d.is_simulator === 1,
        last_seen_at: d.last_seen_at,
        revoked_at: d.revoked_at,
      })),
    );
  });

  r.get('/console/api/summary', consoleGuard, (req, res) => {
    const shopCode = typeof req.query.shop === 'string' ? req.query.shop : '';
    const shop = db.get<{ id: string }>('SELECT id FROM shops WHERE code = ?', [shopCode]);
    if (!shop) {
      res.status(404).json(apiError('SHOP_NOT_FOUND', 'Shop not found'));
      return;
    }
    res.json(buildStateSummary(db, shop.id));
  });

  r.get('/console/events', consoleGuard, (req, res) => {
    const shopCode = typeof req.query.shop === 'string' ? req.query.shop : '';
    const shop = db.get<{ id: string }>('SELECT id FROM shops WHERE code = ?', [shopCode]);
    if (!shop) {
      res.status(404).json(apiError('SHOP_NOT_FOUND', 'Shop not found'));
      return;
    }

    res.set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();
    res.write('retry: 3000\n\n');

    const writeEvent = (ev: ConsoleEvent) => {
      res.write(`data: ${JSON.stringify(ev)}\n\n`);
    };

    const initial = [...recent(shop.id), ...recent('scenarios')].sort((a, b) => a.at - b.at);
    for (const ev of initial) writeEvent(ev);

    const unsubShop = subscribe(shop.id, writeEvent);
    const unsubScenarios = subscribe('scenarios', writeEvent);
    const heartbeat = setInterval(() => {
      res.write(': ping\n\n');
    }, 20_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      unsubShop();
      unsubScenarios();
    });
  });

  if (!config.isProd) {
    r.post('/console/api/test-event', requireAdmin(config), (req, res) => {
      const parsed = TestEventBody.safeParse(req.body);
      const shopCode = parsed.success ? parsed.data?.shopCode : undefined;
      const shop = shopCode
        ? db.get<{ id: string }>('SELECT id FROM shops WHERE code = ?', [shopCode])
        : db.get<{ id: string }>('SELECT id FROM shops ORDER BY created_at LIMIT 1');
      if (!shop) {
        res.status(404).json(apiError('SHOP_NOT_FOUND', 'No shop found for test event'));
        return;
      }
      const ev: ConsoleEvent = {
        kind: 'batch',
        shopId: shop.id,
        deviceId: 'd000000001',
        deviceName: 'Counter 1',
        batchId: `test-${Date.now()}`,
        opCount: 1,
        applied: 1,
        duplicates: 0,
        rejected: 0,
        replayed: false,
        at: Date.now(),
      };
      publish(ev);
      res.json({ ok: true, event: ev });
    });
  }

  return r;
}
