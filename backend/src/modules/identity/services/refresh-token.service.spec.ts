import { RefreshTokenService } from './refresh-token.service.js';

describe('RefreshTokenService', () => {
  const userId = '11111111-1111-4111-8111-111111111111';

  let config: any;
  let tokens: Map<string, { owner: string; ttl: number }>;
  let sessions: Map<string, Set<string>>;
  let redis: any;
  let service: RefreshTokenService;

  beforeEach(() => {
    config = {
      get: vi.fn(() => undefined),
    };
    tokens = new Map();
    sessions = new Map();
    redis = {
      eval: vi.fn((script: string, _keys: number, ...args: string[]) => {
        if (script.includes('SMEMBERS')) {
          const hashes = sessions.get(args[0]) ?? new Set<string>();
          for (const hash of hashes) tokens.delete(args[1] + hash);
          sessions.delete(args[0]);
          return hashes.size;
        }
        if (script.includes('local owner') && script.includes("'SADD'")) {
          const current = tokens.get(args[0]);
          if (!current || current.owner !== args[3]) return 0;
          tokens.delete(args[0]);
          tokens.set(args[2], { owner: args[3], ttl: Number(args[6]) });
          const hashes = sessions.get(args[1]) ?? new Set<string>();
          hashes.delete(args[4]);
          hashes.add(args[5]);
          sessions.set(args[1], hashes);
          return 1;
        }
        if (script.includes('local owner')) {
          const current = tokens.get(args[0]);
          if (!current || current.owner !== args[2]) return 0;
          tokens.delete(args[0]);
          sessions.get(args[1])?.delete(args[3]);
          return 1;
        }
        tokens.set(args[0], { owner: args[2], ttl: Number(args[3]) });
        const hashes = sessions.get(args[1]) ?? new Set<string>();
        hashes.add(args[4]);
        sessions.set(args[1], hashes);
        return 1;
      }),
    };
    service = new RefreshTokenService(redis, config);
  });

  it('stores a hashed JTI with a TTL derived from the token expiry', async () => {
    const future = Math.floor(Date.now() / 1000) + 3600;
    await service.issue(userId, 'jti-1', service.ttlSeconds({ exp: future } as any));

    const [key, userKey] = redis.eval.mock.calls[0].slice(2) as string[];
    expect(key).toMatch(/^refresh:token:[a-f0-9]{64}$/);
    expect(key).not.toContain('jti-1');
    expect(tokens.get(key)).toMatchObject({ owner: userId, ttl: 3600 });
    expect(userKey).toBe(`refresh:user:${userId}`);
  });

  it('rotates a session atomically and rejects reuse of the old token', async () => {
    const future = Math.floor(Date.now() / 1000) + 3600;
    await service.issue(userId, 'jti-1', service.ttlSeconds({ exp: future } as any));

    await expect(
      service.rotate(userId, 'jti-1', 'jti-2', 3600),
    ).resolves.toBe(true);
    await expect(
      service.rotate(userId, 'jti-1', 'jti-3', 3600),
    ).resolves.toBe(false);
    await expect(
      service.rotate(userId, 'jti-2', 'jti-3', 3600),
    ).resolves.toBe(true);
  });

  it('revokes one session or all sessions for a user', async () => {
    await service.issue(userId, 'jti-1', 3600);
    await service.issue(userId, 'jti-2', 3600);

    await expect(service.revoke(userId, 'jti-1')).resolves.toBe(true);
    await expect(service.revoke(userId, 'jti-1')).resolves.toBe(false);
    await expect(service.revokeAll(userId)).resolves.toBe(1);
    expect(tokens.size).toBe(0);
    expect(sessions.size).toBe(0);
  });

  it('falls back to the configured refresh expiry when a token has no exp', () => {
    config.get.mockImplementation((key: string) =>
      key === 'JWT_REFRESH_EXPIRY' ? '12h' : undefined,
    );
    expect(service.ttlSeconds({} as any)).toBe(12 * 3600);
  });
});
