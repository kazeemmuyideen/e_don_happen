import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import type { Redis } from 'ioredis';
import { randomUUID } from 'node:crypto';
import { REDIS_CLIENT } from '../../../redis/redis.module.js';
import { Report } from '../entities/report.entity.js';
import {
  ReportState,
  VOTABLE_REPORT_STATES,
} from '../interfaces/report.interface.js';

const LOCK_KEY = 'signal:report-lifecycle:stale';
const DEFAULT_STALE_AFTER_HOURS = 48;
const DEFAULT_INTERVAL_MS = 600_000;
const MIN_INTERVAL_MS = 30_000;
const RELEASE_LOCK_SCRIPT =
  "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";

@Injectable()
export class ReportLifecycleService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(ReportLifecycleService.name);
  private intervalTimer?: NodeJS.Timeout;
  private initialRunTimer?: NodeJS.Timeout;

  constructor(
    private readonly config: ConfigService,
    private readonly dataSource: DataSource,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  onApplicationBootstrap() {
    if (!this.enabled) return;
    if (this.isTestEnvironment) return;

    this.intervalTimer = setInterval(() => {
      void this.runCycle().catch((error) => this.logger.error(error));
    }, this.intervalMs);
    this.intervalTimer.unref?.();

    this.initialRunTimer = setTimeout(() => {
      void this.runCycle().catch((error) => this.logger.error(error));
    }, 1_000);
    this.initialRunTimer.unref?.();
  }

  onApplicationShutdown() {
    if (this.initialRunTimer) clearTimeout(this.initialRunTimer);
    this.initialRunTimer = undefined;
    if (this.intervalTimer) clearInterval(this.intervalTimer);
    this.intervalTimer = undefined;
  }

  async runCycle(now = new Date()): Promise<number> {
    if (!this.enabled) return 0;

    let token: string | null;
    try {
      token = await this.acquireLock();
    } catch (error) {
      this.logger.warn(
        `Report stale sweep skipped: ${
          error instanceof Error ? error.message : 'redis unavailable'
        }`,
      );
      return 0;
    }

    if (!token) {
      this.logger.debug('Report stale sweep skipped: lifecycle lock is held');
      return 0;
    }

    try {
      return await this.sweepStaleReports(now);
    } finally {
      await this.releaseLock(token);
    }
  }

  async sweepStaleReports(now = new Date()): Promise<number> {
    const cutoff = new Date(
      now.getTime() - this.staleAfterHours * 60 * 60 * 1000,
    );
    const staleAt = now.toISOString();
    const result = await this.dataSource
      .createQueryBuilder()
      .update(Report)
      .set({
        state: ReportState.STALE,
        metadata: () =>
          `COALESCE("metadata", '{}'::jsonb) || jsonb_build_object('staleAt', '${staleAt}')`,
      })
      .where('state IN (:...states)', {
        states: VOTABLE_REPORT_STATES,
      })
      .andWhere('submitted_at < :cutoff', { cutoff })
      .execute();

    const updated = result.affected ?? 0;
    if (updated > 0) {
      this.logger.log(
        JSON.stringify({
          event: 'reports.stale_sweep',
          scanned: updated,
          updated,
          cutoff: cutoff.toISOString(),
        }),
      );
    }
    return updated;
  }

  private async acquireLock(): Promise<string | null> {
    const token = randomUUID();
    const result = await this.redis.set(
      LOCK_KEY,
      token,
      'PX',
      this.lockTtlMs,
      'NX',
    );
    return result === 'OK' ? token : null;
  }

  private async releaseLock(token: string): Promise<void> {
    try {
      await this.redis.eval(RELEASE_LOCK_SCRIPT, 1, LOCK_KEY, token);
    } catch (error) {
      this.logger.warn(
        `Report lifecycle lock release failed: ${
          error instanceof Error ? error.message : 'redis unavailable'
        }`,
      );
    }
  }

  private get enabled(): boolean {
    const value = this.config.get<boolean>('reportLifecycle.enabled');
    return typeof value === 'boolean' ? value : value !== false;
  }

  private get staleAfterHours(): number {
    const value = this.config.get<number>('reportLifecycle.staleAfterHours');
    const parsed = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(parsed) && parsed > 0
      ? parsed
      : DEFAULT_STALE_AFTER_HOURS;
  }

  private get intervalMs(): number {
    const value = this.config.get<number>('reportLifecycle.intervalMs');
    const parsed = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(parsed)) return DEFAULT_INTERVAL_MS;
    return Math.max(MIN_INTERVAL_MS, Math.trunc(parsed));
  }

  private get lockTtlMs(): number {
    return Math.max(1, Math.floor(this.intervalMs * 0.9));
  }

  private get isTestEnvironment(): boolean {
    return (
      this.config.get<string>('environment') === 'test' ||
      process.env.NODE_ENV === 'test'
    );
  }
}
