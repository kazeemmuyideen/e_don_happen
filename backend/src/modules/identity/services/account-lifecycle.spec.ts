import { NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AuthService } from './auth.service.js';
import { AccountStatus, UserRole } from '../interfaces/identity.interface.js';
import { DeleteAccountDto } from '../dto/auth.dto.js';
import { User } from '../entities/user.entity.js';
import { UserLocationPreference } from '../entities/user-location-preference.entity.js';
import { Report } from '../../reports/entities/report.entity.js';
import { Confirmation } from '../../incidents/entities/confirmation.entity.js';
import { NotificationSubscription } from '../../notifications/entities/notification-subscription.entity.js';
import { NotificationSubscriptionArea } from '../../notifications/entities/notification-subscription-area.entity.js';
import { WebPushDevice } from '../../notifications/entities/web-push-device.entity.js';
import { SOSRequest } from '../../sos/entities/sos-request.entity.js';
import { Responder } from '../../community/entities/responder.entity.js';
import { SOSRecipient } from '../../sos/entities/sos-recipient.entity.js';
import { NotificationDelivery } from '../../notifications/entities/notification-delivery.entity.js';

const USER_ID = 'user-1';

const makeUser = (overrides: Record<string, unknown> = {}) => ({
  id: USER_ID,
  phone: '+2348012345678',
  displayName: 'Ada',
  role: UserRole.RESIDENT,
  accountStatus: AccountStatus.ACTIVE,
  language: 'en',
  communityId: 'community-1',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  privacySettings: { showPhone: false },
  metadata: { lgas: ['Yaba'], internalSecret: 'do-not-export' },
  ...overrides,
});

const makeManager = (
  currentUser: any = makeUser(),
  overrides: Record<string, any> = {},
): any => ({
  findOne: vi.fn(async (entity: unknown) => {
    if (entity === User) return currentUser;
    return null;
  }),
  count: vi.fn().mockResolvedValue(0),
  countBy: vi.fn().mockResolvedValue(0),
  find: vi.fn(async (entity: unknown) => {
    if (entity === Report) {
      return [
        {
          id: 'report-1',
          category: 'flooding',
          description: 'Water on the road',
          observedAt: new Date('2026-02-01T10:00:00.000Z'),
          submittedAt: new Date('2026-02-01T10:05:00.000Z'),
          state: 'verified',
          confirmationsCount: 3,
          disputesCount: 1,
          locationPrecision: 'area',
          metadata: {
            areaName: 'Yaba',
            postcode: '101245',
            internalSecret: 'do-not-export',
          },
        },
      ];
    }
    if (entity === Confirmation) {
      return [
        {
          id: 'confirmation-1',
          reportIdOrIncidentId: 'report-1',
          confirmationOrDispute: 'confirm',
          firsthandFlag: true,
          createdAt: new Date('2026-02-02T10:00:00.000Z'),
        },
      ];
    }
    if (entity === NotificationSubscription) {
      return [
        {
          category: 'flooding',
          latitude: 6.52,
          longitude: 3.37,
          areaOrRadius: 2,
          priorityThreshold: 'normal',
          quietHours: null,
        },
      ];
    }
    if (entity === WebPushDevice) {
      return [
        {
          id: 'device-1',
          endpoint: 'https://push.example/secret-endpoint',
          keys: { auth: 'auth-secret', p256dh: 'p256dh-secret' },
          createdAt: new Date('2026-01-02T00:00:00.000Z'),
        },
      ];
    }
    if (entity === SOSRequest) {
      return [
        {
          id: 'sos-1',
          incidentType: 'medical',
          message: 'Need help',
          locationLabel: 'Yaba',
          locationSnapshot: { type: 'Point', coordinates: [3.37, 6.52] },
          createdAt: new Date('2026-03-01T00:00:00.000Z'),
          state: 'active',
        },
      ];
    }
    if (entity === Responder) {
      return [
        {
          userId: USER_ID,
          communityId: 'community-1',
          availabilityWindow: { from: '08:00', to: '18:00' },
          status: 'active',
          qualificationsOrRoleClaims: { secret: 'do-not-export' },
        },
      ];
    }
    if (entity === UserLocationPreference) {
      return [
        {
          userId: USER_ID,
          selectedArea: { type: 'Polygon', coordinates: [] },
          radius: 2,
          permissionState: 'granted',
          retentionPreference: 'default',
        },
      ];
    }
    if (entity === NotificationDelivery) {
      return [
        {
          id: 'delivery-1',
          channel: 'push',
          provider: 'web-push',
          deliveryState: 'acknowledged',
          payload: { title: 'Nearby update', body: 'A report matched.' },
          createdAt: new Date('2026-02-03T10:00:00.000Z'),
          recipientId: USER_ID,
          endpoint: 'https://push.example/secret-endpoint',
        },
      ];
    }
    return [];
  }),
  update: vi.fn().mockResolvedValue({ affected: 1 }),
  delete: vi.fn().mockResolvedValue({ affected: 1 }),
  ...overrides,
});

const makeService = (manager: any) => {
  const users = {};
  const otp = {};
  const jwt = {};
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const refreshTokens = { revokeAll: vi.fn().mockResolvedValue(1) };
  const db = {
    transaction: vi.fn(async (cb: (value: any) => Promise<any>) =>
      cb(manager),
    ),
    manager,
  };
  const service = new AuthService(
    users as any,
    otp as any,
    jwt as any,
    audit as any,
    refreshTokens as any,
    db as any,
  );
  return { service, audit, refreshTokens, db };
};

describe('account lifecycle', () => {
  afterEach(() => vi.clearAllMocks());

  it('exports only the authenticated user data without push credentials', async () => {
    const manager = makeManager();
    const { service } = makeService(manager);

    const result: any = await service.exportAccount(USER_ID);

    expect(result.profile).toMatchObject({
      id: USER_ID,
      phone: '+2348012345678',
      displayName: 'Ada',
      role: UserRole.RESIDENT,
      accountStatus: AccountStatus.ACTIVE,
      language: 'en',
      communityId: 'community-1',
      lgas: ['Yaba'],
      privacySettings: { showPhone: false },
    });
    expect(result.reports).toHaveLength(1);
    expect(result.reports[0].metadata).toEqual({
      areaName: 'Yaba',
      postcode: '101245',
    });
    expect(result.confirmations).toHaveLength(1);
    expect(result.notificationSubscriptions).toHaveLength(1);
    expect(result.pushDevices).toEqual([
      { id: 'device-1', createdAt: new Date('2026-01-02T00:00:00.000Z') },
    ]);
    expect(result.notifications).toEqual([
      {
        id: 'delivery-1',
        channel: 'push',
        provider: 'web-push',
        deliveryState: 'acknowledged',
        payload: { title: 'Nearby update', body: 'A report matched.' },
        createdAt: new Date('2026-02-03T10:00:00.000Z'),
      },
    ]);
    expect(result.sosRequests).toHaveLength(1);
    expect(result.responderProfiles).toHaveLength(1);
    expect(result.locationPreferences).toHaveLength(1);

    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain('secret-endpoint');
    expect(serialized).not.toContain('auth-secret');
    expect(serialized).not.toContain('p256dh-secret');
    expect(serialized).not.toContain('do-not-export');
    expect(serialized).not.toContain('internalSecret');

    const reportCall = manager.find.mock.calls.find(
      ([entity]: [unknown]) => entity === Report,
    );
    expect(reportCall?.[1]).toMatchObject({ where: { reporterId: USER_ID } });
    const subscriptionCall = manager.find.mock.calls.find(
      ([entity]: [unknown]) => entity === NotificationSubscription,
    );
    expect(subscriptionCall?.[1]).toMatchObject({ where: { userId: USER_ID } });
  });

  it('anonymizes the user, removes private data and revokes sessions after commit', async () => {
    const manager = makeManager();
    const { service, audit, refreshTokens, db } = makeService(manager);

    const result = await service.deleteAccount(USER_ID, {
      confirmation: 'DELETE',
      reason: 'privacy request',
    });

    expect(result).toEqual({ success: true, message: 'Account deleted' });
    expect(manager.update).toHaveBeenCalledWith(
      User,
      { id: USER_ID },
      expect.objectContaining({
        displayName: 'Deleted resident',
        language: 'en',
        communityId: null,
        privacySettings: null,
        lastLoginAt: null,
        accountStatus: AccountStatus.DEACTIVATED,
        metadata: { deletedAt: expect.any(String) },
      }),
    );

    const update = manager.update.mock.calls[0][2];
    expect(update.phone).toMatch(/^deleted:[a-f0-9]{12}$/);
    expect(update.phone.length).toBeLessThanOrEqual(20);

    const deletedByUser = [
      UserLocationPreference,
      NotificationSubscription,
      NotificationSubscriptionArea,
      WebPushDevice,
      Responder,
      Confirmation,
    ];
    const deletedByRecipient = [NotificationDelivery, SOSRecipient];
    for (const entity of deletedByUser) {
      expect(manager.delete).toHaveBeenCalledWith(entity, { userId: USER_ID });
    }
    for (const entity of deletedByRecipient) {
      expect(manager.delete).toHaveBeenCalledWith(entity, {
        recipientId: USER_ID,
      });
    }
    expect(manager.countBy).toHaveBeenCalledWith(Confirmation, {
      reportIdOrIncidentId: 'report-1',
      confirmationOrDispute: 'confirm',
    });
    expect(manager.delete).not.toHaveBeenCalledWith(Report, expect.anything());
    expect(manager.delete).toHaveBeenCalledWith(Confirmation, {
      userId: USER_ID,
    });
    expect(manager.delete).not.toHaveBeenCalledWith(
      SOSRequest,
      expect.anything(),
    );

    expect(refreshTokens.revokeAll).toHaveBeenCalledWith(USER_ID);
    expect(audit.record).toHaveBeenCalledWith({
      actorId: USER_ID,
      action: 'identity.delete_account',
      targetId: USER_ID,
      reason: 'privacy request',
    });
    expect(db.transaction.mock.invocationCallOrder[0]).toBeLessThan(
      refreshTokens.revokeAll.mock.invocationCallOrder[0],
    );
  });

  it('creates a distinct deterministic tombstone per user', async () => {
    const phones: string[] = [];

    for (const userId of ['user-1', 'user-2']) {
      const manager = makeManager(makeUser({ id: userId }));
      const { service } = makeService(manager);
      await service.deleteAccount(userId, { confirmation: 'DELETE' });
      phones.push(manager.update.mock.calls[0][2].phone);
    }

    expect(phones[0]).toMatch(/^deleted:/);
    expect(phones[1]).toMatch(/^deleted:/);
    expect(phones[0]).not.toBe(phones[1]);
    expect(phones.every((phone) => phone.length <= 20)).toBe(true);
  });

  it('requires community ownership to be transferred first', async () => {
    const manager = makeManager(makeUser(), {
      count: vi.fn().mockResolvedValue(1),
    });
    const { service, audit, refreshTokens } = makeService(manager);

    await expect(
      service.deleteAccount(USER_ID, { confirmation: 'DELETE' }),
    ).rejects.toThrow('Transfer community ownership');

    expect(manager.update).not.toHaveBeenCalled();
    expect(manager.delete).not.toHaveBeenCalled();
    expect(refreshTokens.revokeAll).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('rejects a second deletion when the account is no longer active', async () => {
    const manager = makeManager(
      makeUser({ accountStatus: AccountStatus.DEACTIVATED }),
    );
    const { service, audit, refreshTokens } = makeService(manager);

    await expect(
      service.deleteAccount(USER_ID, { confirmation: 'DELETE' }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(manager.update).not.toHaveBeenCalled();
    expect(manager.delete).not.toHaveBeenCalled();
    expect(refreshTokens.revokeAll).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('validates the DELETE confirmation and optional reason via the DTO', async () => {
    const valid = plainToInstance(DeleteAccountDto, {
      confirmation: 'DELETE',
      reason: 'privacy',
    });
    expect(await validate(valid)).toHaveLength(0);

    const invalid = plainToInstance(DeleteAccountDto, {
      confirmation: 'delete',
      reason: 'x'.repeat(501),
    });
    const errors = await validate(invalid);
    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining(['confirmation', 'reason']),
    );

    const missing = plainToInstance(DeleteAccountDto, {});
    const missingErrors = await validate(missing);
    expect(missingErrors.map((error) => error.property)).toContain(
      'confirmation',
    );
  });
});
