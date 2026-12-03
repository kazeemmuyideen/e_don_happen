import { BadRequestException } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter.js';

describe('HttpExceptionFilter', () => {
  let filter: HttpExceptionFilter;
  let res: any;
  let req: any;
  let host: any;
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    filter = new HttpExceptionFilter();
    res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };
    req = {
      method: 'POST',
      path: '/api/reports/123',
      route: { path: '/reports/:id' },
      baseUrl: '/api',
      requestId: 'request-1',
      startedAt: Date.now() - 5,
      user: { id: 'user-1' },
    };
    host = {
      switchToHttp: () => ({
        getResponse: () => res,
        getRequest: () => req,
      }),
    };
    errorSpy = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    warnSpy = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('logs and preserves HTTP exception responses', () => {
    filter.catch(new BadRequestException('Invalid report'), host);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: 'Invalid report',
      error: 'Bad Request',
      statusCode: 400,
    });
    expect(warnSpy).toHaveBeenCalledOnce();

    const payload = JSON.parse(warnSpy.mock.calls[0][0] as string);
    expect(payload).toMatchObject({
      event: 'http.error',
      requestId: 'request-1',
      method: 'POST',
      path: '/api/reports/:id',
      statusCode: 400,
      userId: 'user-1',
      error: { name: 'BadRequestException', message: 'Invalid report' },
    });
    expect(payload.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('returns a generic body for unknown errors without changing status', () => {
    filter.catch(new Error('boom'), host);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      statusCode: 500,
      message: 'Internal server error',
    });
    expect(errorSpy).toHaveBeenCalledOnce();

    const payload = JSON.parse(errorSpy.mock.calls[0][0] as string);
    expect(payload).toMatchObject({
      event: 'http.error',
      statusCode: 500,
      error: { name: 'Error', message: 'boom' },
    });
    expect(payload.error.stack).toContain('Error: boom');
  });

  it('does not log request bodies, headers, or tokens', () => {
    req.body = { password: 'secret', phone: '08012345678' };
    req.headers = { authorization: 'Bearer token' };

    filter.catch(new Error('boom'), host);

    const line = errorSpy.mock.calls[0][0] as string;
    expect(line).not.toContain('secret');
    expect(line).not.toContain('08012345678');
    expect(line).not.toContain('Bearer token');
  });
});
