import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import type { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../../../redis/redis.module.js';
import type { JwtPayload } from '../interfaces/identity.interface.js';

const ISSUE_SCRIPT = `
redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[2])
redis.call('SADD', KEYS[2], ARGV[3])
redis.call('EXPIRE', KEYS[2], ARGV[2])
return 1
`;

const ROTATE_SCRIPT = `
local owner = redis.call('GET', KEYS[1])
if not owner or owner ~= ARGV[1] then return 0 end
redis.call('DEL', KEYS[1])
redis.call('SET', KEYS[3], ARGV[1], 'EX', ARGV[4])
redis.call('SREM', KEYS[2], ARGV[2])
redis.call('SADD', KEYS[2], ARGV[3])
redis.call('EXPIRE', KEYS[2], ARGV[4])
return 1
`;

const REVOKE_SCRIPT = `
local owner = redis.call('GET', KEYS[1])
if not owner or owner ~= ARGV[1] then return 0 end
redis.call('DEL', KEYS[1])
redis.call('SREM', KEYS[2], ARGV[2])
return 1
`;

const REVOKE_ALL_SCRIPT = `
local hashes = redis.call('SMEMBERS', KEYS[1])
for _, hash in ipairs(hashes) do
  redis.call('DEL', ARGV[1] .. hash)
end
redis.call('DEL', KEYS[1])
return #hashes
`;

const TOKEN_PREFIX = 'refresh:token:';
const USER_PREFIX = 'refresh:user:';

@Injectable()
export class RefreshTokenService {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly config: ConfigService,
  ) {}

  hashJti(jti: string): string {
    return createHash('sha256').update(jti).digest('hex');
  }

  ttlSeconds(payload: JwtPayload): number {
    if (typeof payload.exp === 'number')
      return Math.max(1, payload.exp - Math.floor(Date.now() / 1000));
    return this.parseExpiry(
      this.config.get<string>('JWT_REFRESH_EXPIRY') || '7d',
    );
  }

  async issue(userId: string, jti: string, ttlSeconds: number): Promise<void> {
    const hash = this.hashJti(jti);
    await this.redis.eval(
      ISSUE_SCRIPT,
      2,
      this.tokenKey(hash),
      this.userKey(userId),
      userId,
      ttlSeconds,
      hash,
    );
  }

  async rotate(
    userId: string,
    oldJti: string,
    newJti: string,
    ttlSeconds: number,
  ): Promise<boolean> {
    const oldHash = this.hashJti(oldJti);
    const newHash = this.hashJti(newJti);
    const result = await this.redis.eval(
      ROTATE_SCRIPT,
      3,
      this.tokenKey(oldHash),
      this.userKey(userId),
      this.tokenKey(newHash),
      userId,
      oldHash,
      newHash,
      ttlSeconds,
    );
    return Number(result) === 1;
  }

  async revoke(userId: string, jti: string): Promise<boolean> {
    const hash = this.hashJti(jti);
    const result = await this.redis.eval(
      REVOKE_SCRIPT,
      2,
      this.tokenKey(hash),
      this.userKey(userId),
      userId,
      hash,
    );
    return Number(result) === 1;
  }

  async revokeAll(userId: string): Promise<number> {
    const result = await this.redis.eval(
      REVOKE_ALL_SCRIPT,
      1,
      this.userKey(userId),
      TOKEN_PREFIX,
    );
    return Number(result) || 0;
  }

  private tokenKey(hash: string) {
    return `${TOKEN_PREFIX}${hash}`;
  }

  private userKey(userId: string) {
    return `${USER_PREFIX}${userId}`;
  }

  private parseExpiry(value: string): number {
    const match = /^(\d+)([smhd]?)$/.exec(value.trim());
    if (!match) return 7 * 24 * 3600;
    const amount = Number(match[1]);
    const multiplier = { s: 1, m: 60, h: 3600, d: 86400 }[
      match[2] as 's' | 'm' | 'h' | 'd'
    ] ?? 1;
    return Math.max(1, amount * multiplier);
  }
}
