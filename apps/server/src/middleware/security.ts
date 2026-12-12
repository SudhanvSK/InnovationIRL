import type { NextFunction, Request, Response } from 'express';
import { apiError } from '@khata/core';
import type { DeviceAuth } from '../auth';
import { rateLimit } from '../rateLimit';

export function securityHeaders(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (req.path === '/v1' || req.path.startsWith('/v1/')) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
}

export function bodyLimitErrorHandler(err: unknown, _req: Request, res: Response, next: NextFunction): void {
  if (typeof err === 'object' && err !== null && 'status' in err && (err as { status?: unknown }).status === 413) {
    res.status(413).json(apiError('BAD_REQUEST', 'Payload too large'));
    return;
  }
  // Bad JSON and other body parser errors: answer 400 and log nothing, because the parser's message quotes the body.
  if (typeof err === 'object' && err !== null && 'type' in err && typeof (err as { type?: unknown }).type === 'string') {
    const status = (err as { status?: unknown }).status;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      res.status(400).json(apiError('BAD_REQUEST', 'Invalid request body'));
      return;
    }
  }
  next(err);
}

export function pushRateLimit() {
  return rateLimit({
    windowMs: 60_000,
    max: 120,
    key: (req, res) => (res.locals.auth as DeviceAuth | undefined)?.deviceId ?? req.ip ?? 'x',
  });
}
