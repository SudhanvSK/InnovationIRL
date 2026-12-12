import type { AddressInfo } from 'node:net';
import express from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../src/config';
import { log } from '../src/log';
import { errorHandler, notFound } from '../src/middleware/errors';
import { requestId } from '../src/middleware/requestId';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('log redaction', () => {
  it('redacts sensitive keys and object values while keeping safe primitives', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    log.info('x', {
      phone: '9876543210',
      count: 2,
      customerName: 'Ramesh',
      deviceToken: 'tok-123',
      joinSecret: 'sec-123',
      adminKey: 'k-123',
      authorization: 'Bearer abc',
      cookie: 'ks=1',
      password: 'pw',
      nested: { a: 1 },
      empty: null,
    });

    expect(spy).toHaveBeenCalledTimes(1);
    const raw = spy.mock.calls[0]?.[0] as string;
    expect(raw).toContain('"phone":"[redacted]"');
    expect(raw).toContain('"count":2');

    const parsed = JSON.parse(raw) as Record<string, unknown>;
    expect(parsed.level).toBe('info');
    expect(parsed.msg).toBe('x');
    expect(typeof parsed.t).toBe('number');
    expect(parsed.customerName).toBe('[redacted]');
    expect(parsed.deviceToken).toBe('[redacted]');
    expect(parsed.joinSecret).toBe('[redacted]');
    expect(parsed.adminKey).toBe('[redacted]');
    expect(parsed.authorization).toBe('[redacted]');
    expect(parsed.cookie).toBe('[redacted]');
    expect(parsed.password).toBe('[redacted]');
    expect(parsed.nested).toBe('[object]');
    expect(parsed.empty).toBeNull();
  });

  it('supports warn and error levels', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    log.warn('w', { ok: true });
    log.error('e', { token: 'secret' });
    expect(spy).toHaveBeenCalledTimes(2);
    expect(JSON.parse(spy.mock.calls[0]?.[0] as string).level).toBe('warn');
    const errLine = JSON.parse(spy.mock.calls[1]?.[0] as string) as Record<string, unknown>;
    expect(errLine.level).toBe('error');
    expect(errLine.token).toBe('[redacted]');
  });
});

describe('loadConfig', () => {
  it('applies dev defaults and requires ADMIN_KEY in production', () => {
    const dev = loadConfig({ NODE_ENV: 'development' });
    expect(dev.port).toBe(8787);
    expect(dev.dataDir).toBe('./data');
    expect(dev.adminKey).toBe('dev-admin-key');
    expect(dev.version).toBe('0.1.0');
    expect(dev.isProd).toBe(false);
    expect(dev.allowSimulation).toBe(true);

    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow('ADMIN_KEY missing');
    const prod = loadConfig({ NODE_ENV: 'production', ADMIN_KEY: 'super-secret', ALLOW_SIMULATION: 'false', PORT: '9000' });
    expect(prod.isProd).toBe(true);
    expect(prod.port).toBe(9000);
    expect(prod.allowSimulation).toBe(false);
  });
});

describe('requestId and error middleware', () => {
  it('sets x-request-id and handles 404/500 JSON errors', async () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const app = express();
    app.use(requestId);
    app.get('/ok', (_req, res) => {
      res.json({ requestId: res.locals.requestId });
    });
    app.get('/boom', () => {
      throw new Error('kaboom');
    });
    app.use(notFound);
    app.use(errorHandler);

    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    try {
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      const okRes = await fetch(`${base}/ok`);
      expect(okRes.status).toBe(200);
      const rid = okRes.headers.get('x-request-id');
      expect(rid).toBeTruthy();
      expect(await okRes.json()).toEqual({ requestId: rid });

      const nfRes = await fetch(`${base}/missing`);
      expect(nfRes.status).toBe(404);
      expect(await nfRes.json()).toEqual({ error: { code: 'NOT_FOUND', message: 'Not found' } });

      const errRes = await fetch(`${base}/boom`);
      expect(errRes.status).toBe(500);
      expect(await errRes.json()).toEqual({ error: { code: 'INTERNAL', message: 'Internal error' } });
      expect(spy).toHaveBeenCalledTimes(1);
      const logged = JSON.parse(spy.mock.calls[0]?.[0] as string) as Record<string, unknown>;
      expect(logged.msg).toBe('unhandled');
      expect(logged.path).toBe('/boom');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
