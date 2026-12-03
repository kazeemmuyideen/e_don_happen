import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  api,
  clearSession,
  isOfflineError,
  saveSession,
  session,
} from './api.js';

function response(status, body) {
  return {
    status,
    ok: status >= 200 && status < 300,
    text: async () => {
      if (body === undefined || body === null) return '';
      return typeof body === 'string' ? body : JSON.stringify(body);
    },
  };
}

function stubFetch(implementation) {
  const fetchMock = vi.fn(implementation);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('api', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    clearSession();
  });

  it('prefixes requests with /api and parses JSON responses', async () => {
    const fetchMock = stubFetch(async () => response(200, { ok: true }));

    await expect(api('/health')).resolves.toEqual({ ok: true });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/health');
  });

  it('serializes object bodies and sets the JSON content type', async () => {
    const fetchMock = stubFetch(async () => response(200, { id: 1 }));

    await api('/reports', {
      method: 'POST',
      body: { category: 'road', description: 'Pothole' },
    });

    const options = fetchMock.mock.calls[0][1];
    expect(options.headers.get('Content-Type')).toBe('application/json');
    expect(options.body).toBe(
      JSON.stringify({ category: 'road', description: 'Pothole' }),
    );
  });

  it('adds the bearer token and device id headers', async () => {
    localStorage.setItem('signal:device-id', 'device-test-123');
    saveSession({ accessToken: 'token-1', refreshToken: 'refresh-1' });
    const fetchMock = stubFetch(async () => response(200, { id: 1 }));

    await api('/me');

    const headers = fetchMock.mock.calls[0][1].headers;
    expect(headers.get('Authorization')).toBe('Bearer token-1');
    expect(headers.get('X-Device-Id')).toBe('device-test-123');
  });

  it('returns null for 204 responses', async () => {
    stubFetch(async () => response(204));

    await expect(api('/reports/1', { method: 'DELETE' })).resolves.toBeNull();
  });

  it('retries retryable GET failures and then succeeds', async () => {
    const fetchMock = stubFetch(
      vi
        .fn()
        .mockResolvedValueOnce(response(503, { message: 'busy' }))
        .mockResolvedValueOnce(response(200, { ok: true })),
    );

    await expect(api('/reports', { retryDelay: 1 })).resolves.toEqual({
      ok: true,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry non-GET failures', async () => {
    const fetchMock = stubFetch(async () =>
      response(503, { message: 'busy' }),
    );

    await expect(api('/reports', { method: 'POST' })).rejects.toMatchObject({
      status: 503,
      code: 'HTTP_503',
      retryable: false,
      message: 'busy',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('refreshes an expired session once and retries the request', async () => {
    saveSession({ accessToken: 'old-token', refreshToken: 'refresh-old' });
    const fetchMock = stubFetch(async (url, options) => {
      if (url === '/api/auth/refresh') {
        expect(options.method).toBe('POST');
        expect(options.body).toBe(
          JSON.stringify({ refreshToken: 'refresh-old' }),
        );
        return response(200, {
          accessToken: 'new-token',
          refreshToken: 'refresh-new',
        });
      }
      if (url === '/api/me') {
        const authorization = options.headers.get('Authorization');
        if (authorization === 'Bearer old-token')
          return response(401, { message: 'expired' });
        if (authorization === 'Bearer new-token') return response(200, { id: 7 });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    await expect(api('/me')).resolves.toEqual({ id: 7 });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(session()).toMatchObject({
      accessToken: 'new-token',
      refreshToken: 'refresh-new',
    });
  });

  it('clears the session when refreshing fails', async () => {
    saveSession({ accessToken: 'old-token', refreshToken: 'refresh-old' });
    stubFetch(async (url) => {
      if (url === '/api/auth/refresh')
        return response(401, { message: 'invalid refresh token' });
      return response(401, { message: 'expired' });
    });

    await expect(api('/me')).rejects.toMatchObject({
      status: 401,
      code: 'AUTH_EXPIRED',
      message: 'Your session expired. Please sign in again.',
    });
    expect(session()).toBeNull();
  });

  it('reports timeouts as retryable request errors', async () => {
    stubFetch(
      (_url, options) =>
        new Promise((_resolve, reject) => {
          options.signal.addEventListener(
            'abort',
            () => reject(new DOMException('Aborted', 'AbortError')),
            { once: true },
          );
        }),
    );

    await expect(
      api('/slow', { method: 'POST', timeout: 10 }),
    ).rejects.toMatchObject({
      code: 'TIMEOUT',
      retryable: true,
      message: 'The request timed out. Check your connection and try again.',
    });
  });

  it('reports offline network failures', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    stubFetch(async () => {
      throw new TypeError('Failed to fetch');
    });

    const error = await api('/reports', { method: 'POST' }).catch(
      (failure) => failure,
    );

    expect(error).toMatchObject({
      code: 'NETWORK_OFFLINE',
      offline: true,
      retryable: false,
      message: 'You are offline. Reconnect and try again.',
    });
    expect(isOfflineError(error)).toBe(true);
  });

  it('reports online network failures as retryable server unreachable errors', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    stubFetch(async () => {
      throw new TypeError('Failed to fetch');
    });

    await expect(api('/reports', { method: 'POST' })).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      offline: false,
      retryable: true,
      message: 'Cannot reach the server. Check that the backend is running.',
    });
    expect(isOfflineError(new Error('other'))).toBe(false);
  });
});
