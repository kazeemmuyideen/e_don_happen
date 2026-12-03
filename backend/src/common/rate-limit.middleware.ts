import { Inject, Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.module.js';
import { JwtTokenService } from '../modules/identity/services/jwt.service.js';

const RATE_LIMIT_SCRIPT = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('TTL', KEYS[1])
return {current, ttl}
`;

const DEVICE_ID_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

interface RateBucket {
  key: string;
  windowSeconds: number;
  max: number;
  label: string;
}

@Injectable()
export class RateLimitMiddleware implements NestMiddleware {
  private readonly logger = new Logger(RateLimitMiddleware.name);

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly config: ConfigService,
    private readonly tokens: JwtTokenService,
  ) {}

  async use(req: Request, res: Response, next: NextFunction) {
    const path = req.originalUrl.split('?')[0];
    if (
      path === '/api/health' ||
      path === '/api/ready' ||
      path === '/api/metrics' ||
      path.startsWith('/api/webhooks/')
    ) {
      next();
      return;
    }

    const windowSeconds = this.numberSetting('RATE_LIMIT_WINDOW_SECONDS', 60);
    const authPath = path.startsWith('/api/auth/');
    const mutatingPath = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(
      req.method.toUpperCase(),
    );
    const expensivePath = this.isExpensiveRoute(req.method, path);
    const tier = authPath ? 'auth' : expensivePath ? 'expensive' : 'api';
    const max = authPath
      ? this.numberSetting('AUTH_RATE_LIMIT_MAX', 20)
      : expensivePath
        ? this.numberSetting('EXPENSIVE_RATE_LIMIT_MAX', 30)
        : this.numberSetting('RATE_LIMIT_MAX', 300);
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const userId = this.authenticatedUserId(req);
    const key = `rate:${tier}:${clientIp}:${userId ? `user:${userId}` : 'anon'}`;
    const buckets: RateBucket[] = [
      { key, windowSeconds, max, label: 'ip-user' },
    ];
    const device = this.deviceHash(req);

    if (device) {
      const deviceMax = authPath
        ? this.numberSetting('DEVICE_AUTH_RATE_LIMIT_MAX', 10)
        : expensivePath
          ? this.numberSetting('DEVICE_EXPENSIVE_RATE_LIMIT_MAX', 15)
          : this.numberSetting('DEVICE_RATE_LIMIT_MAX', 180);
      buckets.push({
        key: `rate:device:${tier}:${device}`,
        windowSeconds,
        max: deviceMax,
        label: 'device',
      });
      if (
        path === '/api/auth/send-otp' ||
        path === '/api/auth/verify-otp'
      ) {
        const sending = path.endsWith('/send-otp');
        buckets.push({
          key: `rate:otp:${sending ? 'send' : 'verify'}:device:${device}`,
          windowSeconds: this.numberSetting(
            sending
              ? 'OTP_SEND_DEVICE_WINDOW_SECONDS'
              : 'OTP_VERIFY_DEVICE_WINDOW_SECONDS',
            900,
          ),
          max: this.numberSetting(
            sending ? 'OTP_SEND_DEVICE_LIMIT' : 'OTP_VERIFY_DEVICE_LIMIT',
            sending ? 8 : 20,
          ),
          label: sending ? 'otp-send-device' : 'otp-verify-device',
        });
      }
    }

    try {
      let retryAfter = 0;
      let limited: RateBucket | undefined;
      for (const bucket of buckets) {
        const { count, ttl } = await this.hit(
          bucket.key,
          bucket.windowSeconds,
        );
        retryAfter = Math.max(retryAfter, ttl);
        if (bucket.label === 'ip-user') {
          const resetAt = Math.floor(Date.now() / 1000) + Math.max(ttl, 0);
          res.setHeader('RateLimit-Limit', String(bucket.max));
          res.setHeader(
            'RateLimit-Remaining',
            String(Math.max(0, bucket.max - count)),
          );
          res.setHeader('RateLimit-Reset', String(resetAt));
        }
        if (count > bucket.max) {
          limited = bucket;
          break;
        }
      }
      if (limited) {
        this.logBlocked(limited, req, { tier, device, userId });
        res.setHeader('Retry-After', String(Math.max(retryAfter, 1)));
        res.status(429).json({
          statusCode: 429,
          message: 'Too many requests. Try again later.',
        });
        return;
      }
    } catch {
      this.logger.warn('Rate limiter unavailable');
      if (authPath || mutatingPath) {
        res.status(503).json({
          statusCode: 503,
          message: authPath
            ? 'Authentication is temporarily unavailable.'
            : 'This request is temporarily unavailable.',
        });
        return;
      }
    }
    next();
  }

  private async hit(key: string, windowSeconds: number) {
    const [count, ttl] = (await this.redis.eval(
      RATE_LIMIT_SCRIPT,
      1,
      key,
      windowSeconds,
    )) as [number | string, number | string];
    return { count: Number(count), ttl: Number(ttl) };
  }

  private deviceHash(req: Request) {
    const header = req.headers['x-device-id'];
    const raw = Array.isArray(header) ? header[0] : header;
    if (typeof raw !== 'string') return undefined;
    const value = raw.trim();
    if (!DEVICE_ID_PATTERN.test(value)) return undefined;
    return this.hashValue(value);
  }

  private logBlocked(
    bucket: RateBucket,
    req: Request,
    meta: { tier: string; device?: string; userId?: string },
  ) {
    this.logger.warn(
      JSON.stringify({
        event: bucket.label.startsWith('otp-')
          ? 'otp_abuse.blocked'
          : 'rate_limit.blocked',
        bucket: bucket.label,
        tier: meta.tier,
        method: req.method,
        path: req.originalUrl.split('?')[0],
        ip: this.hashValue(req.ip || req.socket.remoteAddress || 'unknown').slice(
          0,
          12,
        ),
        device: meta.device?.slice(0, 12),
        user: meta.userId,
      }),
    );
  }

  private hashValue(value: string) {
    return createHash('sha256').update(value).digest('hex');
  }

  private isExpensiveRoute(method: string, path: string) {
    if (method !== 'POST') return false;
    return (
      path === '/api/sos' ||
      path === '/api/reports' ||
      /^\/api\/reports\/[^/]+\/evidence(?:\/upload)?$/.test(path) ||
      path === '/api/billing/payments/checkout'
    );
  }

  private authenticatedUserId(req: Request) {
    const user = (req as Request & { user?: { id?: unknown } }).user;
    if (typeof user?.id === 'string' && user.id) return user.id;
    const token = req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return undefined;
    try {
      const payload = this.tokens.verifyAccessToken(token);
      return typeof payload.sub === 'string' && payload.sub
        ? payload.sub
        : undefined;
    } catch {
      return undefined;
    }
  }

  private numberSetting(name: string, fallback: number) {
    const configured = Number(this.config.get<string>(name));
    return Number.isInteger(configured) && configured > 0
      ? configured
      : fallback;
  }
}
