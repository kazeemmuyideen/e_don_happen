import { REDACTED, redact } from './redact.js';

describe('redact', () => {
  it('redacts sensitive keys recursively', () => {
    const input = {
      authorization: 'Bearer token',
      nested: { password: 'secret', token: 'abc' },
      items: [{ phone: '08012345678', keep: 'value' }],
      safe: 'ok',
    };

    expect(redact(input)).toEqual({
      authorization: REDACTED,
      nested: { password: REDACTED, token: REDACTED },
      items: [{ phone: REDACTED, keep: 'value' }],
      safe: 'ok',
    });
  });

  it('matches sensitive keys case-insensitively', () => {
    expect(
      redact({
        Authorization: 'a',
        'Set-Cookie': 'b',
        accessToken: 'c',
        RefreshToken: 'd',
        X_HUB_SIGNATURE_256: 'e',
        rawBody: Buffer.from('body'),
        payload: { any: 'thing' },
        keys: [{ p256dh: 'p', auth: 'a' }],
      }),
    ).toEqual({
      Authorization: REDACTED,
      'Set-Cookie': REDACTED,
      accessToken: REDACTED,
      RefreshToken: REDACTED,
      X_HUB_SIGNATURE_256: 'e',
      rawBody: REDACTED,
      payload: REDACTED,
      keys: REDACTED,
    });
  });

  it('does not mutate the original value', () => {
    const input = { password: 'secret', nested: { token: 'abc' } };
    redact(input);
    expect(input).toEqual({ password: 'secret', nested: { token: 'abc' } });
  });

  it('passes through primitives, dates, and buffers', () => {
    const date = new Date('2026-01-01T00:00:00.000Z');
    const buffer = Buffer.from('raw');

    expect(redact('text')).toBe('text');
    expect(redact(42)).toBe(42);
    expect(redact(null)).toBeNull();
    expect(redact(date)).toBe(date);
    expect(redact(buffer)).toBe(buffer);
  });
});
