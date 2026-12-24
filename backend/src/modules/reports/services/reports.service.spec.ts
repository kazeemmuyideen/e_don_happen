import { ForbiddenException } from '@nestjs/common';
import { ReportsService } from './reports.service.js';
import { Report } from '../entities/report.entity.js';
import { ReportState } from '../interfaces/report.interface.js';

function makeService(overrides: Record<string, any> = {}) {
  const reports = {
    count: vi.fn().mockResolvedValue(3),
    find: vi.fn().mockResolvedValue([]),
    save: vi.fn(),
    ...overrides.reports,
  };
  const confirmations = {
    find: vi.fn().mockResolvedValue([]),
    ...overrides.confirmations,
  };
  const users = {
    find: vi.fn().mockResolvedValue([]),
    ...overrides.users,
  };
  const repository = {
    findById: vi.fn(),
    findForFeed: vi.fn(),
    countVerifiedByReporterIds: vi.fn().mockReturnValue(new Map()),
    ...overrides.repository,
  };
  const db = {
    transaction: vi.fn(async (cb: any) => cb(overrides.manager ?? managerMock())),
    query: vi.fn().mockResolvedValue([]),
    ...overrides.db,
  };
  const service = new ReportsService(
    reports as any,
    confirmations as any,
    users as any,
    repository as any,
    db as any,
    { notifyReport: vi.fn() } as any,
    { validateForReport: vi.fn() } as any,
    { resolve: vi.fn() } as any,
  );
  return { service, reports, confirmations, users, repository, db };
}

function managerMock(report: Partial<Report> = {}) {
  const base: Partial<Report> = {
    id: 'report-1',
    reporterId: 'user-1',
    category: 'traffic',
    description: 'Heavy traffic on the bridge',
    state: ReportState.CORROBORATED,
    confirmationsCount: 2,
    disputesCount: 0,
    anonymous: false,
    observedAt: new Date('2026-01-01T08:00:00Z'),
    submittedAt: new Date('2026-01-01T09:00:00Z'),
    coordinatesOrArea: { type: 'Point', coordinates: [3.37, 6.52] },
    locationPrecision: 'area',
    metadata: { areaName: 'Lagos Mainland' },
    ...report,
  };
  return {
    findOne: vi.fn().mockResolvedValue(base as Report),
    findOneBy: vi.fn().mockResolvedValue(null),
    save: vi.fn().mockResolvedValue(base),
    create: vi.fn((_e: any, value: any) => value),
    countBy: vi.fn().mockResolvedValue(3),
  };
}

describe('ReportsService', () => {
  describe('present / anonymous', () => {
    it('hides reporter identity for anonymous reports in public views', async () => {
      const report = {
        id: 'report-1',
        reporterId: 'user-1',
        category: 'security',
        description: 'Suspicious movement reported',
        state: ReportState.VERIFIED,
        anonymous: true,
        confirmationsCount: 4,
        disputesCount: 0,
        observedAt: new Date(),
        submittedAt: new Date(),
        coordinatesOrArea: { type: 'Point', coordinates: [3.37, 6.52] },
        locationPrecision: 'area',
        metadata: { areaName: 'Lagos Mainland' },
        reporter: { displayName: 'Secret Person' },
      } as unknown as Report;
      const { service } = makeService({
        repository: { findById: vi.fn().mockResolvedValue(report) },
      });

      const result = await service.getReport('report-1');

      expect(result.anonymous).toBe(true);
      expect(result.reporterId).toBeNull();
      expect(result.reporter.displayName).toBe('Anonymous resident');
      expect(result.reporter.trustedContributor).toBe(false);
    });

    it('reveals identity to the owner of an anonymous report', async () => {
      const report = {
        id: 'report-1',
        reporterId: 'user-1',
        category: 'security',
        description: 'Suspicious movement reported',
        state: ReportState.VERIFIED,
        anonymous: true,
        confirmationsCount: 4,
        disputesCount: 0,
        observedAt: new Date(),
        submittedAt: new Date(),
        coordinatesOrArea: { type: 'Point', coordinates: [3.37, 6.52] },
        locationPrecision: 'area',
        metadata: { areaName: 'Lagos Mainland' },
        reporter: { displayName: 'Secret Person' },
      } as unknown as Report;
      const { service } = makeService({
        repository: { findById: vi.fn().mockResolvedValue(report) },
      });

      const result = await service.getReport('report-1', 'user-1');

      expect(result.reporterId).toBe('user-1');
      expect(result.reporter.displayName).toBe('Secret Person');
    });
  });

  describe('recheckReport', () => {
    it('refreshes an existing confirmation timestamp', async () => {
      const manager = managerMock();
      const existing = {
        userId: 'user-2',
        reportIdOrIncidentId: 'report-1',
        confirmationOrDispute: 'confirm',
        firsthandFlag: true,
        createdAt: new Date('2026-01-01T10:00:00Z'),
      };
      manager.findOneBy = vi.fn().mockResolvedValue(existing);
      const { service, repository } = makeService({ manager });
      repository.findById = vi.fn().mockResolvedValue(manager.findOne());

      const before = existing.createdAt.getTime();
      const result = await service.recheckReport('user-2', 'report-1');

      expect(existing.confirmationOrDispute).toBe('confirm');
      expect(existing.createdAt.getTime()).toBeGreaterThanOrEqual(before);
      expect(manager.save).toHaveBeenCalledWith(existing);
      expect(result.id).toBe('report-1');
    });

    it('rejects rechecking your own report', async () => {
      const manager = managerMock({ reporterId: 'user-1' });
      const { service } = makeService({ manager });

      await expect(service.recheckReport('user-1', 'report-1')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('rejects recheck when the report is closed', async () => {
      const manager = managerMock({ state: ReportState.REMOVED });
      const { service } = makeService({ manager });

      await expect(service.recheckReport('user-2', 'report-1')).rejects.toThrow(
        /closed for voting/,
      );
    });
  });

  describe('leaderboard', () => {
    it('merges verified reports and confirmations into a ranked list', async () => {
      const { service, db, users } = makeService();
      db.query = vi
        .fn()
        .mockResolvedValueOnce([
          { userId: 'u1', verifiedCount: 2 },
          { userId: 'u2', verifiedCount: 1 },
        ])
        .mockResolvedValueOnce([
          { userId: 'u1', confirmCount: 4 },
          { userId: 'u3', confirmCount: 5 },
        ]);
      users.find = vi.fn().mockResolvedValue([
        { id: 'u1', displayName: 'Ada' },
        { id: 'u2', displayName: 'Bola' },
        { id: 'u3', displayName: 'Chidi' },
      ]);

      const result = await service.leaderboard({ days: 7, limit: 10 });

      // u1: 2*3 + 4 = 10, u3: 5, u2: 3
      expect(result.items.map((item: any) => item.userId)).toEqual([
        'u1',
        'u3',
        'u2',
      ]);
      expect(result.items[0]).toMatchObject({
        rank: 1,
        displayName: 'Ada',
        score: 10,
        verifiedReports: 2,
        confirmations: 4,
      });
      expect(result.windowDays).toBe(7);
    });

    it('returns an empty list when there is no activity', async () => {
      const { service } = makeService();
      const result = await service.leaderboard({});
      expect(result.items).toEqual([]);
    });
  });

  describe('getFeed with viewer', () => {
    it('marks reports the viewer has confirmed', async () => {
      const report = {
        id: 'report-1',
        reporterId: 'user-9',
        category: 'traffic',
        description: 'Slow traffic after the rain',
        state: ReportState.CORROBORATED,
        anonymous: false,
        confirmationsCount: 2,
        disputesCount: 0,
        observedAt: new Date(),
        submittedAt: new Date('2026-01-01T09:00:00Z'),
        coordinatesOrArea: { type: 'Point', coordinates: [3.37, 6.52] },
        locationPrecision: 'area',
        metadata: { areaName: 'Lagos Mainland' },
        reporter: { displayName: 'Kemi' },
      } as unknown as Report;
      const { service, repository, confirmations } = makeService({
        repository: {
          findById: vi.fn(),
          findForFeed: vi.fn().mockResolvedValue({
            reports: [report],
            hasMore: false,
          }),
          countVerifiedByReporterIds: vi.fn().mockReturnValue(new Map()),
        },
      });
      confirmations.find = vi.fn().mockResolvedValue([
        {
          userId: 'viewer-1',
          reportIdOrIncidentId: 'report-1',
          confirmationOrDispute: 'confirm',
          createdAt: new Date('2026-01-02T10:00:00Z'),
        },
      ]);

      const items = (await service.getFeed({}, 'viewer-1')) as any[];

      expect(items[0].viewerConfirmed).toBe(true);
      expect(items[0].viewerConfirmedAt).toBeInstanceOf(Date);
      expect(confirmations.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ userId: 'viewer-1' }),
        }),
      );
      void repository;
    });
  });
});
