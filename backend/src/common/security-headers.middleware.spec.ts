import type { NextFunction, Request, Response } from 'express';
import { securityHeaders } from './security-headers.middleware.js';

describe('securityHeaders', () => {
  let req: Request;
  let res: Response;
  let next: NextFunction;
  let headers: Record<string, string>;

  beforeEach(() => {
    headers = {};
    req = {
      path: '/api/reports',
      secure: false,
      headers: {},
    } as unknown as Request;
    res = {
      setHeader: vi.fn((name: string, value: string) => {
        headers[name] = value;
      }),
      hasHeader: vi.fn((name: string) => name in headers),
    } as unknown as Response;
    next = vi.fn();
  });

  it('sets hardening headers on every API response', () => {
    securityHeaders(req, res, next);

    expect(headers['Content-Security-Policy']).toBe(
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    );
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['X-Frame-Options']).toBe('DENY');
    expect(headers['Cross-Origin-Opener-Policy']).toBe('same-origin');
    expect(headers['Cross-Origin-Resource-Policy']).toBe('same-origin');
    expect(headers['Referrer-Policy']).toBe('no-referrer');
    expect(headers['Permissions-Policy']).toContain('camera=()');
    expect(headers['Permissions-Policy']).toContain('geolocation=(self)');
    expect(headers['Cache-Control']).toBe('no-store');
    expect(headers['X-Robots-Tag']).toBe('noindex');
    expect(headers['Strict-Transport-Security']).toBeUndefined();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('allows a stricter cache policy when already set', () => {
    res.setHeader('Cache-Control', 'public, max-age=86400');

    securityHeaders(req, res, next);

    expect(headers['Cache-Control']).toBe('public, max-age=86400');
  });

  it('sends HSTS on HTTPS requests', () => {
    (req as unknown as { secure: boolean }).secure = true;

    securityHeaders(req, res, next);

    expect(headers['Strict-Transport-Security']).toBe(
      'max-age=31536000; includeSubDomains; preload',
    );
  });

  it('trusts the forwarded proto header behind a proxy', () => {
    req.headers['x-forwarded-proto'] = 'https';

    securityHeaders(req, res, next);

    expect(headers['Strict-Transport-Security']).toContain('max-age=31536000');
  });

  it('uses the relaxed CSP only for API docs', () => {
    (req as unknown as { path: string }).path = '/api/docs';

    securityHeaders(req, res, next);

    expect(headers['Content-Security-Policy']).toContain("script-src 'self'");
  });
});
