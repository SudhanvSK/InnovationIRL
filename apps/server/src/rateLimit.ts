import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { apiError } from '@khata/core';

type Bucket = { count: number; resetAt: number };

export function rateLimit(opts: { windowMs: number; max: number; key: (req: Request, res: Response) => string }): RequestHandler {
  const buckets = new Map<string, Bucket>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (buckets.size > 1000) {
      for (const [k, b] of buckets) {
        if (now >= b.resetAt) buckets.delete(k);
      }
    }
    const k = opts.key(req, res);
    const existing = buckets.get(k);
    if (!existing || now >= existing.resetAt) {
      buckets.set(k, { count: 1, resetAt: now + opts.windowMs });
      next();
      return;
    }
    if (existing.count >= opts.max) {
      res.status(429).json(apiError('RATE_LIMITED', 'Too many requests'));
      return;
    }
    existing.count += 1;
    next();
  };
}
