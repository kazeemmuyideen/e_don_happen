import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';

const REQUEST_ID_PATTERN = /^[a-zA-Z0-9._-]{1,128}$/;

export interface RequestContext {
  requestId?: string;
  startedAt?: number;
}

export function getRequestId(req: Request): string | undefined {
  return (req as Request & RequestContext).requestId;
}

export function getRequestStartedAt(req: Request): number | undefined {
  return (req as Request & RequestContext).startedAt;
}

export function requestContext(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const incoming = req.header('x-request-id');
  const requestId =
    incoming && REQUEST_ID_PATTERN.test(incoming) ? incoming : randomUUID();
  const context = req as Request & RequestContext;
  context.requestId = requestId;
  context.startedAt = Date.now();
  res.setHeader('X-Request-Id', requestId);
  next();
}
