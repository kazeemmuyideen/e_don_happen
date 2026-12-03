import { ConfigService } from '@nestjs/config';
import { ReportLifecycleService } from './report-lifecycle.service.js';
import { Report } from '../entities/report.entity.js';
import {
  ReportState,
  VOTABLE_REPORT_STATES,
} from '../interfaces/report.interface.js';

const LOCK_KEY = 'signal:report-lifecycle:stale';
const NOW = new Date('2026-01-01T12:00:00.000Z');
const CUTOFF = new Date(NOW.getTime() - 48 * 60 * 60 * 1000);

function makeService(
  lifecycle: Record<string, unknown> = {},
  redisOverrides: Record<string, unknown> = {},
  affected = 0,
) {
  const queryBuilder = {
    update: vi.fn().mockReturnThis(),
    set: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    execute: vi.fn().mockResolvedValue({ affected }),
  };
  const dataSource = {
    createQueryBuilder: vi.fn(() => queryBuilder),
  };
  const redis = {
    set: vi.fn().mockResolvedValue('OK'),
    eval: vi.fn().mockResolvedValue(1),
    ...redisOverrides,
  };
  const config = new ConfigService({
    environment: 'development',
    reportLifecycle: {
      enabled: true,
      staleAfterHours: 48,
      intervalMs: 600_000,
      ...lifecycle,
    },
  });
  const service = new ReportLifecycleService(
    config,
    dataSource as never,
    redis as never,
  );
  return { service, queryBuilder, dataSource, redis };
}

describe('ReportLifecycleService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('does not start an interval or run when disabled', () => {
    const setIntervalSpy = vi.spyOn(globalThis, 'setInterval');
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');
    const { service, redis } = makeService({ enabled: false });

    service.onApplicationBootstrap();
    service.onApplicationShutdown();

    expect(setIntervalSpy).not.toHaveBeenCalled();
    expect(setTimeoutSpy).not.toHaveBeenCalled();
    expect(redis.set).not.toHaveBeenCalled();
  });

  it('does not auto-run under NODE_ENV=test', () => {
    vi.stubEnv('NODE_ENV', 'test');
    const setIntervalSpy = vi.spyOn(globalThis, 'setInterval');
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');
    const { service, redis } = makeService();

    service.onApplicationBootstrap();
    service.onApplicationShutdown();

    expect(setIntervalSpy).not.toHaveBeenCalled();
    expect(setTimeoutSpy).not.toHaveBeenCalled();
    expect(redis.set).not.toHaveBeenCalled();
  });

  it('starts unrefd timers outside test and clears them on shutdown', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const intervalTimer = { unref: vi.fn() } as unknown as NodeJS.Timeout;
    const initialTimer = { unref: vi.fn() } as unknown as NodeJS.Timeout;
    const setIntervalSpy = vi
      .spyOn(globalThis, 'setInterval')
      .mockReturnValue(intervalTimer);
    const setTimeoutSpy = vi
      .spyOn(globalThis, 'setTimeout')
      .mockReturnValue(initialTimer);
    const clearIntervalSpy = vi
      .spyOn(globalThis, 'clearInterval')
      .mockImplementation(() => {});
    const clearTimeoutSpy = vi
      .spyOn(globalThis, 'clearTimeout')
      .mockImplementation(() => {});
    const { service } = makeService();

    service.onApplicationBootstrap();

    expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 600_000);
    expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 1_000);
    expect(intervalTimer.unref).toHaveBeenCalledTimes(1);
    expect(initialTimer.unref).toHaveBeenCalledTimes(1);

    service.onApplicationShutdown();

    expect(clearIntervalSpy).toHaveBeenCalledWith(intervalTimer);
    expect(clearTimeoutSpy).toHaveBeenCalledWith(initialTimer);
  });

  it('computes the cutoff and bulk-updates stale-eligible reports', async () => {
    const { service, queryBuilder, dataSource } = makeService({}, {}, 3);
    const logSpy = vi.spyOn(
      (service as unknown as { logger: { log: () => void } }).logger,
      'log',
    );

    await expect(service.sweepStaleReports(NOW)).resolves.toBe(3);

    expect(dataSource.createQueryBuilder).toHaveBeenCalledTimes(1);
    expect(queryBuilder.update).toHaveBeenCalledWith(Report);

    const values = queryBuilder.set.mock.calls[0][0];
    expect(values.state).toBe(ReportState.STALE);
    expect(values.metadata).toBeInstanceOf(Function);
    const metadataSql = values.metadata();
    expect(metadataSql).toContain(
      `COALESCE("metadata", '{}'::jsonb) || jsonb_build_object('staleAt', '${NOW.toISOString()}')`,
    );

    expect(queryBuilder.where).toHaveBeenCalledWith(
      'state IN (:...states)',
      { states: VOTABLE_REPORT_STATES },
    );
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'submitted_at < :cutoff',
      { cutoff: CUTOFF },
    );
    expect(logSpy).toHaveBeenCalledWith(
      JSON.stringify({
        event: 'reports.stale_sweep',
        scanned: 3,
        updated: 3,
        cutoff: CUTOFF.toISOString(),
      }),
    );
  });

  it('does not log when no report is updated', async () => {
    const { service } = makeService({}, {}, 0);
    const logSpy = vi.spyOn(
      (service as unknown as { logger: { log: () => void } }).logger,
      'log',
    );

    await expect(service.sweepStaleReports(NOW)).resolves.toBe(0);

    expect(logSpy).not.toHaveBeenCalled();
  });

  it('skips the cycle when the distributed lock is unavailable', async () => {
    const { service, dataSource, redis } = makeService({}, {
      set: vi.fn().mockResolvedValue(null),
    });

    await expect(service.runCycle(NOW)).resolves.toBe(0);

    expect(redis.set).toHaveBeenCalledWith(
      LOCK_KEY,
      expect.any(String),
      'PX',
      540_000,
      'NX',
    );
    expect(dataSource.createQueryBuilder).not.toHaveBeenCalled();
    expect(redis.eval).not.toHaveBeenCalled();
  });

  it('sweeps and releases the matching lock token on success', async () => {
    const { service, dataSource, redis } = makeService({}, {}, 2);

    await expect(service.runCycle(NOW)).resolves.toBe(2);

    expect(dataSource.createQueryBuilder).toHaveBeenCalledTimes(1);
    expect(redis.set).toHaveBeenCalledWith(
      LOCK_KEY,
      expect.any(String),
      'PX',
      540_000,
      'NX',
    );
    const token = redis.set.mock.calls[0][1];
    expect(redis.eval).toHaveBeenCalledWith(
      expect.any(String),
      1,
      LOCK_KEY,
      token,
    );
  });

  it('skips without throwing when Redis errors during lock acquisition', async () => {
    const { service, dataSource } = makeService({}, {
      set: vi.fn().mockRejectedValue(new Error('redis down')),
    });

    await expect(service.runCycle(NOW)).resolves.toBe(0);

    expect(dataSource.createQueryBuilder).not.toHaveBeenCalled();
  });
});
