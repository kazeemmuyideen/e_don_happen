import { createHash } from 'node:crypto';
import { RateLimitMiddleware } from './rate-limit.middleware.js';

describe('RateLimitMiddleware', () => {
  let redis: any;
  let config: any;
  let tokens: any;
  let middleware: RateLimitMiddleware;
  let req: any;
  let res: any;
  let next: any;

  const settings: Record<string, string> = {
    RATE_LIMIT_WINDOW_SECONDS: '60',
    RATE_LIMIT_MAX: '300',
    AUTH_RATE_LIMIT_MAX: '20',
    EXPENSIVE_RATE_LIMIT_MAX: '2',
    DEVICE_RATE_LIMIT_MAX: '180',
    DEVICE_AUTH_RATE_LIMIT_MAX: '10',
    DEVICE_EXPENSIVE_RATE_LIMIT_MAX: '15',
    OTP_SEND_DEVICE_LIMIT: '8',
    OTP_SEND_DEVICE_WINDOW_SECONDS: '900',
    OTP_VERIFY_DEVICE_LIMIT: '20',
    OTP_VERIFY_DEVICE_WINDOW_SECONDS: '900',
  };

  beforeEach(() => {
    redis = { eval: vi.fn().mockResolvedValue([1, 60]) };
    config = {
      get: vi.fn((name: string) => settings[name]),
    };
    tokens = {
      verifyAccessToken: vi.fn(() => ({ sub: 'user-1' })),
    };
    middleware = new RateLimitMiddleware(redis, config, tokens);
    req = {
      originalUrl: '/api/reports',
      method: 'POST',
      ip: '203.0.113.1',
      socket: { remoteAddress: '203.0.113.1' },
      headers: {},
    };
    res = {
      setHeader: vi.fn(),
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };
    next = vi.fn();
  });

  it('exempts health checks and webhooks from rate limiting', async () => {
    await middleware.use(
      { ...req, originalUrl: '/api/health' } as any,
      res,
      next,
    );
    await middleware.use(
      { ...req, originalUrl: '/api/webhooks/payments' } as any,
      res,
      next,
    );

    expect(next).toHaveBeenCalledTimes(2);
    expect(redis.eval).not.toHaveBeenCalled();
  });

  it('uses a stricter user-and-IP bucket for expensive mutations', async () => {
    redis.eval.mockResolvedValue([3, 45]);
    req.headers.authorization = 'Bearer signed-token';

    await middleware.use(req, res, next);

    expect(redis.eval).toHaveBeenCalledWith(
      expect.any(String),
      1,
      'rate:expensive:203.0.113.1:user:user-1',
      60,
    );
    expect(res.setHeader).toHaveBeenCalledWith('RateLimit-Limit', '2');
    expect(res.status).toHaveBeenCalledWith(429);
    expect(next).not.toHaveBeenCalled();
  });

  it('keys anonymous traffic by IP', async () => {
    req.method = 'GET';
    req.originalUrl = '/api/reports?category=flood';

    await middleware.use(req, res, next);

    expect(redis.eval).toHaveBeenCalledWith(
      expect.any(String),
      1,
      'rate:api:203.0.113.1:anon',
      60,
    );
    expect(next).toHaveBeenCalled();
  });

  it('fails closed for authentication routes when Redis is unavailable', async () => {
    redis.eval.mockRejectedValue(new Error('redis down'));
    req.originalUrl = '/api/auth/send-otp';

    await middleware.use(req, res, next);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(next).not.toHaveBeenCalled();
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])(
    'fails closed for %s requests when Redis is unavailable',
    async (method) => {
      redis.eval.mockRejectedValue(new Error('redis down'));
      req.method = method;
      req.originalUrl = '/api/reports';

      await middleware.use(req, res, next);

      expect(res.status).toHaveBeenCalledWith(503);
      expect(next).not.toHaveBeenCalled();
    },
  );

  it('fails closed for authenticated logout when Redis is unavailable', async () => {
    redis.eval.mockRejectedValue(new Error('redis down'));
    req.originalUrl = '/api/auth/logout';

    await middleware.use(req, res, next);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(next).not.toHaveBeenCalled();
  });

  it('allows plain reads when Redis is unavailable', async () => {
    redis.eval.mockRejectedValue(new Error('redis down'));
    req.method = 'GET';
    req.originalUrl = '/api/reports?category=flood';

    await middleware.use(req, res, next);

    expect(res.status).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('adds a hashed device bucket when the device header is valid', async () => {
    const device = 'browser-12345678';
    const hash = createHash('sha256').update(device).digest('hex');
    req.method = 'GET';
    req.originalUrl = '/api/reports?category=flood';
    req.headers['x-device-id'] = device;

    await middleware.use(req, res, next);

    expect(redis.eval).toHaveBeenNthCalledWith(
      2,
      expect.any(String),
      1,
      `rate:device:api:${hash}`,
      60,
    );
    expect(next).toHaveBeenCalled();
  });

  it('ignores malformed device headers', async () => {
    req.method = 'GET';
    req.originalUrl = '/api/reports';
    req.headers['x-device-id'] = 'not a valid id';

    await middleware.use(req, res, next);

    expect(redis.eval).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalled();
  });

  it('blocks a device that exceeds the device bucket', async () => {
    req.method = 'POST';
    req.originalUrl = '/api/reports';
    req.headers.authorization = 'Bearer signed-token';
    req.headers['x-device-id'] = 'browser-12345678';
    redis.eval
      .mockResolvedValueOnce([1, 60])
      .mockResolvedValueOnce([16, 40]);

    await middleware.use(req, res, next);

    expect(res.status).toHaveBeenCalledWith(429);
    expect(next).not.toHaveBeenCalled();
  });

  it.each([
    ['send-otp', 'send'],
    ['verify-otp', 'verify'],
  ])(
    'applies a separate device OTP bucket to %s',
    async (route, bucket) => {
      const device = 'browser-12345678';
      const hash = createHash('sha256').update(device).digest('hex');
      req.method = 'POST';
      req.originalUrl = `/api/auth/${route}`;
      req.headers['x-device-id'] = device;

      await middleware.use(req, res, next);

      expect(redis.eval).toHaveBeenNthCalledWith(
        3,
        expect.any(String),
        1,
        `rate:otp:${bucket}:device:${hash}`,
        900,
      );
      expect(next).toHaveBeenCalled();
    },
  );

  it('blocks OTP sends when the device OTP budget is exhausted', async () => {
    req.method = 'POST';
    req.originalUrl = '/api/auth/send-otp';
    req.headers['x-device-id'] = 'browser-12345678';
    redis.eval
      .mockResolvedValueOnce([1, 60])
      .mockResolvedValueOnce([1, 60])
      .mockResolvedValueOnce([9, 900]);

    await middleware.use(req, res, next);

    expect(res.status).toHaveBeenCalledWith(429);
    expect(next).not.toHaveBeenCalled();
  });
});
