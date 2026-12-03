const SENSITIVE_KEYS = new Set(
  [
    'authorization',
    'cookie',
    'set-cookie',
    'x-hub-signature-256',
    'password',
    'otp',
    'code',
    'token',
    'accessToken',
    'refreshToken',
    'secret',
    'phone',
    'rawBody',
    'payload',
    'endpoint',
    'keys',
    'p256dh',
    'auth',
  ].map((key) => key.toLowerCase()),
);

export const REDACTED = '[REDACTED]';

export function redact<T>(value: T, seen = new WeakSet<object>()): T {
  if (Array.isArray(value)) {
    return value.map((item) => redact(item, seen)) as T;
  }

  if (value && typeof value === 'object') {
    if (value instanceof Date || Buffer.isBuffer(value)) return value;
    if (seen.has(value as object)) return REDACTED as T;
    seen.add(value as object);

    const redacted: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      redacted[key] = SENSITIVE_KEYS.has(key.toLowerCase())
        ? REDACTED
        : redact(item, seen);
    }
    return redacted as T;
  }

  return value;
}
