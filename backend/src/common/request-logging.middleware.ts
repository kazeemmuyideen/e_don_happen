import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { normalizePath } from './request-metrics.middleware.js';
import {
  getRequestId,
  getRequestStartedAt,
} from './request-context.middleware.js';
import { redact } from './logging/redact.js';
import {
  getAuthenticatedUserId,
  hashRequestIp,
} from './logging/request-meta.js';

export interface RequestLoggingOptions {
  enabled?: boolean;
  slowRequestMs?: number;
}

function numberSetting(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function requestLogging(options: RequestLoggingOptions = {}) {
  const logger = new Logger('RequestLogging');
  const enabled = options.enabled ?? process.env.LOG_REQUESTS !== 'false';
  const slowRequestMs = numberSetting(
    options.slowRequestMs ?? process.env.LOG_SLOW_REQUEST_MS,
    1500,
  );

  return (req: Request, res: Response, next: NextFunction) => {
    if (!enabled) {
      next();
      return;
    }

    const middlewareStartedAt = Date.now();
    let recorded = false;
    const record = () => {
      if (recorded) return;
      recorded = true;

      const startedAt = getRequestStartedAt(req) ?? middlewareStartedAt;
      const durationMs = Math.max(0, Date.now() - startedAt);
      const statusCode = Number(res.statusCode || 500);
      const contentLength = res.getHeader('content-length');
      const payload = redact({
        event: 'http.request',
        requestId: getRequestId(req),
        method: String(req.method || 'GET').toUpperCase(),
        path: normalizePath(req),
        statusCode,
        durationMs,
        userId: getAuthenticatedUserId(req),
        contentLength:
          contentLength === undefined ? undefined : Number(contentLength),
        ip: hashRequestIp(req),
        slow: durationMs >= slowRequestMs,
      });
      const line = JSON.stringify(payload);

      if (statusCode >= 500) logger.warn(line);
      else logger.log(line);
    };

    res.once('finish', record);
    res.once('close', record);
    next();
  };
}
