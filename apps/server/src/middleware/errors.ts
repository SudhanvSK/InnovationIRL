import type { NextFunction, Request, Response } from 'express';
import { apiError } from '@khata/core';
import { log } from '../log';

export function notFound(_req: Request, res: Response): void {
  res.status(404).json(apiError('NOT_FOUND', 'Not found'));
}

export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction): void {
  void next;
  const rid = typeof res.locals.requestId === 'string' ? res.locals.requestId : undefined;
  log.error('unhandled', { requestId: rid, path: req.path, err: String(err) });
  res.status(500).json(apiError('INTERNAL', 'Internal error'));
}
