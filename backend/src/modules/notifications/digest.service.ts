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
import { REDIS_CLIENT } from '../../redis/redis.module.js';
import { WhatsAppService } from '../identity/services/whatsapp.service.js';

const LOCK_KEY = 'signal:notifications:digest';
const DEFAULT_INTERVAL_MS = 604_800_000;
const MIN_INTERVAL_MS = 60_000;
const RELEASE_LOCK_SCRIPT =
  "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";

interface DigestReport {
  id: string;
  category: string;
  description: string;
  state: string;
  confirmationsCount: number;
  areaName: string | null;
}

interface DigestSubscriber {
  id: string;
  phone: string;
  language: string;
  latitude: number;
  longitude: number;
  radiusKm: number;
}

const HEADINGS: Record<string, string> = {
  en: 'Weekly community digest',
  yo: 'Àkójọpọ̀ àwọn ìjìlẹ̀ ọ̀sẹ̀',
  ha: 'Takardar bayanan al\'umma na mako',
  ig: 'Njikọta oge obodo nke izu ọsọ',
  pcm: 'Weekly community gist',
};

const OPEN_HINT: Record<string, string> = {
  en: 'Open E don happen to confirm, dispute or read more.',
  yo: "Ṣí E don happen láti ṣe ìtara, ya ìyàn tàbí ka sí i.",
  ha: "Bude E don happen domin tabbatarwa, girmawa ko karanta ƙari.",
  ig: "Meghere E don happen iji kwenye, jụọ ma ọ bụ gbasoo.",
  pcm: "Open E don happen to confirm, argue, or read more.",
};

@Injectable()
export class DigestService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(DigestService.name);
  private intervalTimer?: NodeJS.Timeout;
  private initialRunTimer?: NodeJS.Timeout;

  constructor(
    private readonly config: ConfigService,
    private readonly dataSource: DataSource,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly whatsapp: WhatsAppService,
  ) {}

  onApplicationBootstrap() {
    if (!this.enabled || this.isTestEnvironment) return;
    this.intervalTimer = setInterval(() => {
      void this.runCycle().catch((error) => this.logger.error(error));
    }, this.intervalMs);
    this.intervalTimer.unref?.();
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
        `Digest skipped: ${
          error instanceof Error ? error.message : 'redis unavailable'
        }`,
      );
      return 0;
    }
    if (!token) {
      this.logger.debug('Digest skipped: lock is held');
      return 0;
    }
    try {
      return await this.sendDigests(now);
    } finally {
      await this.releaseLock(token);
    }
  }

  async sendDigests(now = new Date()): Promise<number> {
    if (!this.whatsapp.isConfigured()) {
      this.logger.log(
        JSON.stringify({ event: 'whatsapp.digest.skipped', reason: 'unconfigured' }),
      );
      return 0;
    }

    const subscribers = await this.loadSubscribers();
    if (!subscribers.length) return 0;

    const since = new Date(
      now.getTime() - this.windowDays * 86_400_000,
    ).toISOString();
    let sent = 0;

    for (const subscriber of subscribers) {
      try {
        const reports = await this.topReports(subscriber, since);
        if (!reports.length) continue;
        const message = this.compose(subscriber.language, subscriber, reports, now);
        await this.whatsapp.sendText(subscriber.phone, message);
        sent += 1;
      } catch (error) {
        this.logger.warn(
          JSON.stringify({
            event: 'whatsapp.digest.failed',
            userId: subscriber.id,
            error: error instanceof Error ? error.message : String(error),
          }),
        );
      }
    }

    if (sent > 0) {
      this.logger.log(
        JSON.stringify({
          event: 'whatsapp.digest.sent',
          sent,
          candidates: subscribers.length,
          windowDays: this.windowDays,
        }),
      );
    }
    return sent;
  }

  private async loadSubscribers(): Promise<DigestSubscriber[]> {
    const rows = await this.dataSource.query(
      `SELECT DISTINCT ON (u.id)
         u.id, u.phone, u.language,
         s.latitude, s.longitude, s.area_or_radius
       FROM users u
       INNER JOIN notification_subscriptions s ON s.user_id = u.id
       WHERE u.phone IS NOT NULL
         AND u.account_status = 'active'
       ORDER BY u.id
       LIMIT $1`,
      [this.maxUsersPerCycle],
    );
    return rows.map((row: any) => ({
      id: row.id,
      phone: row.phone,
      language: ['en', 'ha', 'yo', 'ig', 'pcm'].includes(row.language)
        ? row.language
        : 'en',
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      radiusKm: Math.min(Math.max(Number(row.area_or_radius) || 5, 0.1), 100),
    }));
  }

  private async topReports(
    subscriber: DigestSubscriber,
    since: string,
  ): Promise<DigestReport[]> {
    const rows = await this.dataSource.query(
      `SELECT id, category, description, state, confirmations_count, metadata
       FROM reports
       WHERE submitted_at >= $1
         AND state IN ('unverified','under_review','corroborated','verified','disputed')
         AND ST_DWithin(
           coordinates_or_area::geography,
           ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography,
           $4
         )
       ORDER BY confirmations_count DESC, submitted_at DESC
       LIMIT $5`,
      [
        since,
        subscriber.longitude,
        subscriber.latitude,
        Math.round(subscriber.radiusKm * 1000),
        this.reportsPerDigest,
      ],
    );
    return rows.map((row: any) => ({
      id: row.id,
      category: row.category,
      description: String(row.description || '').slice(0, 140),
      state: row.state,
      confirmationsCount: Number(row.confirmations_count) || 0,
      areaName: row.metadata?.areaName || null,
    }));
  }

  private compose(
    language: string,
    subscriber: DigestSubscriber,
    reports: DigestReport[],
    now: Date,
  ): string {
    const heading = HEADINGS[language] ?? HEADINGS.en;
    const area =
      reports[0]?.areaName ||
      `lat ${subscriber.latitude.toFixed(2)}, ${subscriber.longitude.toFixed(2)}`;
    const lines = [
      `${heading} — ${area} (${now.toISOString().slice(0, 10)})`,
      '',
      ...reports.map(
        (report, index) =>
          `${index + 1}. [${report.state}] ${report.category}: ${report.description} (${report.confirmationsCount} confirmations)`,
      ),
      '',
      OPEN_HINT[language] ?? OPEN_HINT.en,
    ];
    return lines.join('\n');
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
        `Digest lock release failed: ${
          error instanceof Error ? error.message : 'redis unavailable'
        }`,
      );
    }
  }

  private get enabled(): boolean {
    const value = this.config.get<boolean>('digest.enabled');
    return typeof value === 'boolean' ? value : value !== false;
  }

  private get intervalMs(): number {
    const parsed = Number(this.config.get<number>('digest.intervalMs'));
    if (!Number.isFinite(parsed)) return DEFAULT_INTERVAL_MS;
    return Math.max(MIN_INTERVAL_MS, Math.trunc(parsed));
  }

  private get windowDays(): number {
    const parsed = Number(this.config.get<number>('digest.windowDays'));
    return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : 7;
  }

  private get maxUsersPerCycle(): number {
    const parsed = Number(this.config.get<number>('digest.maxUsersPerCycle'));
    return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : 200;
  }

  private get reportsPerDigest(): number {
    const parsed = Number(this.config.get<number>('digest.reportsPerDigest'));
    return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : 5;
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
