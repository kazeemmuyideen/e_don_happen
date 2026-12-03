import { EventEmitter } from 'node:events';
import { Logger } from '@nestjs/common';
import { requestLogging } from './request-logging.middleware.js';

describe('requestLogging', () => {
  let logSpy: ReturnType<typeof vi.spyOn>;
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    warnSpy = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function response(statusCode: number, contentLength?: string) {
    const res: any = new EventEmitter();
    res.statusCode = statusCode;
    res.getHeader = vi.fn((name: string) =>
      name.toLowerCase() === 'content-length' ? contentLength : undefined,
    );
    return res;
  }

  function request(overrides: Record<string, unknown> = {}) {
    return {
      method: 'GET',
      path: '/api/reports',
      route: { path: '/reports/:id' },
      baseUrl: '/api',
      requestId: 'request-1',
      ip: '203.0.113.1',
      socket: { remoteAddress: '203.0.113.1' },
      user: { id: 'user-1' },
      ...overrides,
    } as any;
  }

  it('logs once on finish and ignores close', () => {
    const res = response(200, '321');
    const next = vi.fn();

    requestLogging({ enabled: true, slowRequestMs: 1500 })(
      request(),
      res,
      next,
    );

    expect(next).toHaveBeenCalledOnce();

    res.emit('finish');
    res.emit('close');

    expect(logSpy).toHaveBeenCalledOnce();
    expect(warnSpy).not.toHaveBeenCalled();

    const payload = JSON.parse(logSpy.mock.calls[0][0] as string);
    expect(payload).toMatchObject({
      event: 'http.request',
      requestId: 'request-1',
      method: 'GET',
      path: '/api/reports/:id',
      statusCode: 200,
      userId: 'user-1',
      contentLength: 321,
      slow: false,
    });
    expect(payload.ip).toMatch(/^[0-9a-f]{12}$/);
    expect(payload.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('logs at warn level for server errors', () => {
    const res = response(503);

    requestLogging({ enabled: true })(request({ method: 'POST' }), res, vi.fn());
    res.emit('close');

    expect(warnSpy).toHaveBeenCalledOnce();
    expect(logSpy).not.toHaveBeenCalled();
    expect(JSON.parse(warnSpy.mock.calls[0][0] as string)).toMatchObject({
      event: 'http.request',
      statusCode: 503,
      method: 'POST',
    });
  });

  it('does not log when disabled', () => {
    const res = response(200);

    requestLogging({ enabled: false })(request(), res, vi.fn());
    res.emit('finish');

    expect(logSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('never logs request bodies or headers', () => {
    const res = response(200);

    requestLogging({ enabled: true })(
      request({
        body: { password: 'secret' },
        headers: { authorization: 'Bearer token' },
      }),
      res,
      vi.fn(),
    );
    res.emit('finish');

    const line = logSpy.mock.calls[0][0] as string;
    expect(line).not.toContain('secret');
    expect(line).not.toContain('Bearer token');
  });
});
