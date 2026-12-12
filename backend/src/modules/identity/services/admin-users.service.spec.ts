import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AdminUsersService } from './admin-users.service.js';
import { UserRole, AccountStatus } from '../interfaces/identity.interface.js';

const user = {
  id: '11111111-1111-4111-8111-111111111111',
  phone: '+2348000000001',
  displayName: 'Ada Demo',
  role: UserRole.RESIDENT,
  accountStatus: AccountStatus.ACTIVE,
  communityId: '22222222-2222-4222-8222-222222222222',
  language: 'en',
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-02T00:00:00Z'),
  lastLoginAt: new Date('2026-01-03T00:00:00Z'),
  metadata: {
    lgas: ['Yaba'],
    nationalAreas: [{ stateCode: '24', lgaId: '24-11' }],
    internalNote: 'do not expose',
  },
  privacySettings: { showPhone: false },
};

function repository() {
  return {
    findAdminPage: vi.fn(),
    adminSummary: vi.fn(),
    findByIdOrFail: vi.fn(),
    adminDetailCounts: vi.fn(),
  };
}

describe('AdminUsersService', () => {
  let users: ReturnType<typeof repository>;
  let service: AdminUsersService;

  beforeEach(() => {
    users = repository();
    service = new AdminUsersService(users as any);
  });

  it('returns paginated users without private metadata', async () => {
    users.findAdminPage.mockResolvedValue({
      items: [user],
      total: 1,
      limit: 25,
      offset: 0,
    });

    const result = await service.list({ limit: 25, offset: 0 });

    expect(result).toMatchObject({ total: 1, limit: 25, offset: 0 });
    expect(result.items[0]).toMatchObject({
      id: user.id,
      phone: user.phone,
      displayName: user.displayName,
      role: user.role,
      accountStatus: user.accountStatus,
    });
    expect(result.items[0]).not.toHaveProperty('metadata');
    expect(result.items[0]).not.toHaveProperty('privacySettings');
  });

  it('returns role and status totals', async () => {
    users.adminSummary.mockResolvedValue({
      total: 5,
      newLast7Days: 2,
      activeLast7Days: 3,
      byRole: [{ key: 'resident', count: 4 }],
      byStatus: [{ key: 'active', count: 5 }],
    });

    await expect(service.summary()).resolves.toMatchObject({
      total: 5,
      newLast7Days: 2,
      activeLast7Days: 3,
    });
  });

  it('returns account detail with restrictions, audit history and reports', async () => {
    const suspended = {
      ...user,
      accountStatus: AccountStatus.SUSPENDED,
      metadata: {
        ...user.metadata,
        suspensionReason: 'Repeated spam',
        suspendedAt: '2026-01-04T00:00:00.000Z',
      },
    };
    users.findByIdOrFail.mockResolvedValue(suspended);
    users.adminDetailCounts.mockResolvedValue({
      verifiedReports: 10,
      totalReports: 12,
      notificationSubscriptions: 4,
      confirmations: 3,
      sosRequests: 1,
      community: {
        id: user.communityId,
        name: 'Yaba',
        status: 'active',
        plan: 'standard',
      },
      auditHistory: [
        {
          id: 'audit-1',
          action: 'identity.suspend',
          actorId: 'admin-1',
          actorName: 'Kemi Admin',
          targetId: user.id,
          reason: 'Repeated spam',
          timestamp: '2026-01-04T00:00:00.000Z',
        },
      ],
      recentReports: [
        {
          id: 'report-1',
          category: 'traffic',
          state: 'unverified',
          submittedAt: '2026-01-03T00:00:00.000Z',
          description: 'Slow traffic',
        },
      ],
    });

    const result = await service.findOne(user.id);

    expect(users.adminDetailCounts).toHaveBeenCalledWith(suspended);
    expect(result).toMatchObject({
      id: user.id,
      trustedContributor: true,
      nationalAreas: [{ stateCode: '24', lgaId: '24-11' }],
      verifiedReports: 10,
      totalReports: 12,
      notificationSubscriptions: 4,
      confirmations: 3,
      sosRequests: 1,
      community: { name: 'Yaba' },
      restriction: {
        reason: 'Repeated spam',
        since: '2026-01-04T00:00:00.000Z',
      },
      auditHistory: [{ action: 'identity.suspend' }],
      recentReports: [{ id: 'report-1' }],
    });
    expect(result).not.toHaveProperty('metadata');
    expect(result).not.toHaveProperty('privacySettings');
  });
});
