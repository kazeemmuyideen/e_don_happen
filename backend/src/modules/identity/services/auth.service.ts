import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  NotFoundException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { DataSource } from 'typeorm';
import { UserRepository } from '../repositories/user.repository.js';
import { OtpService } from './otp.service.js';
import { JwtTokenService } from './jwt.service.js';
import { RefreshTokenService } from './refresh-token.service.js';
import { User } from '../entities/user.entity.js';
import { UserLocationPreference } from '../entities/user-location-preference.entity.js';
import { Report } from '../../reports/entities/report.entity.js';
import { Confirmation } from '../../incidents/entities/confirmation.entity.js';
import { NotificationDelivery } from '../../notifications/entities/notification-delivery.entity.js';
import { NotificationSubscription } from '../../notifications/entities/notification-subscription.entity.js';
import { NotificationSubscriptionArea } from '../../notifications/entities/notification-subscription-area.entity.js';
import { WebPushDevice } from '../../notifications/entities/web-push-device.entity.js';
import { SOSRequest } from '../../sos/entities/sos-request.entity.js';
import { Responder } from '../../community/entities/responder.entity.js';
import { Community } from '../../community/entities/community.entity.js';
import { SOSRecipient } from '../../sos/entities/sos-recipient.entity.js';
import { UserRole, AccountStatus } from '../interfaces/identity.interface.js';
import type { LoginResponseDto } from '../interfaces/identity.interface.js';
import {
  SendOtpDto,
  VerifyOtpDto,
  CompleteProfileDto,
  UpdateProfileDto,
  RefreshTokenDto,
  LogoutDto,
  DeleteAccountDto,
} from '../dto/auth.dto.js';
import { normalizePhone } from '../utils/phone.js';
import { AuditService } from '../../audit/audit.service.js';
import { GeographyService } from '../../geography/geography.service.js';

const GENERIC_OTP_SEND_MESSAGE =
  'If this number is eligible, a verification code was sent.';
const GENERIC_OTP_VERIFY_MESSAGE = 'Invalid phone number or verification code.';

@Injectable()
export class AuthService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly otpService: OtpService,
    private readonly jwtTokenService: JwtTokenService,
    private readonly audit: AuditService,
    private readonly refreshTokens: RefreshTokenService,
    @Optional() private readonly db?: DataSource,
    @Optional() private readonly geography?: GeographyService,
  ) {}

  async sendOtp(
    sendOtpDto: SendOtpDto,
  ): Promise<{ success: boolean; message: string }> {
    const phone = normalizePhone(sendOtpDto.phone);
    const existingUser = await this.userRepository.findByPhone(phone);

    const inactive =
      existingUser &&
      [
        AccountStatus.BANNED,
        AccountStatus.SUSPENDED,
        AccountStatus.DEACTIVATED,
      ].includes(existingUser.accountStatus);

    if (!inactive) await this.otpService.sendOtp(phone);
    return { success: true, message: GENERIC_OTP_SEND_MESSAGE };
  }

  async verifyOtpAndLogin(
    verifyOtpDto: VerifyOtpDto,
  ): Promise<LoginResponseDto> {
    const phone = normalizePhone(verifyOtpDto.phone);
    const verification = await this.otpService.verifyOtp(
      phone,
      verifyOtpDto.otp,
    );

    if (!verification.success) {
      throw new UnauthorizedException(GENERIC_OTP_VERIFY_MESSAGE);
    }

    let user = await this.userRepository.findByPhone(phone);

    if (!user) {
      user = await this.userRepository.create({
        phone,
        displayName: 'User',
        accountStatus: AccountStatus.ACTIVE,
        role: UserRole.RESIDENT,
      });
    } else if (
      [
        AccountStatus.BANNED,
        AccountStatus.SUSPENDED,
        AccountStatus.DEACTIVATED,
      ].includes(user.accountStatus)
    ) {
      throw new UnauthorizedException(GENERIC_OTP_VERIFY_MESSAGE);
    } else if (user.accountStatus === AccountStatus.PENDING_VERIFICATION) {
      user.accountStatus = AccountStatus.ACTIVE;
      await this.userRepository.update(user.id, {
        accountStatus: AccountStatus.ACTIVE,
      });
    }

    await this.userRepository.updateLastLogin(user.id);

    const accessToken = this.jwtTokenService.generateAccessToken(user);
    const refreshToken = this.jwtTokenService.generateRefreshToken(user);
    const refreshPayload = this.jwtTokenService.decodeToken(refreshToken);
    if (!refreshPayload?.jti) {
      throw new UnauthorizedException('Unable to start session');
    }
    await this.refreshTokens.issue(
      user.id,
      refreshPayload.jti,
      this.refreshTokens.ttlSeconds(refreshPayload),
    );

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        phone: user.phone,
        displayName: user.displayName,
        role: user.role,
        accountStatus: user.accountStatus,
        communityId: user.communityId,
      },
    };
  }

  async completeProfile(
    userId: string,
    profileDto: CompleteProfileDto,
  ): Promise<User> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    user.displayName = profileDto.displayName;
    if (profileDto.language) user.language = profileDto.language;

    return this.userRepository.update(user.id, user);
  }

  async updateProfile(
    userId: string,
    updateProfileDto: UpdateProfileDto,
  ): Promise<User> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (updateProfileDto.displayName)
      user.displayName = updateProfileDto.displayName;
    if (updateProfileDto.language) user.language = updateProfileDto.language;
    if (updateProfileDto.nationalAreas) {
      const nationalAreas = updateProfileDto.nationalAreas.map((area) => {
        const resolved = this.geography?.resolveLocation(area);
        return {
          stateCode: resolved?.stateCode ?? area.stateCode,
          stateName: resolved?.stateName,
          lgaId: resolved?.lgaId ?? area.lgaId,
          lgaName: resolved?.lgaName,
          latitude: resolved?.latitude,
          longitude: resolved?.longitude,
        };
      });
      user.metadata = {
        ...user.metadata,
        nationalAreas,
        lgas: nationalAreas
          .map((area) => area.lgaName)
          .filter((name): name is string => Boolean(name)),
      };
    } else if (updateProfileDto.lgas) {
      user.metadata = { ...user.metadata, lgas: updateProfileDto.lgas };
    }
    if (updateProfileDto.privacySettings) {
      user.privacySettings = {
        ...(user.privacySettings || {}),
        ...Object.fromEntries(
          Object.entries(updateProfileDto.privacySettings).filter(
            ([, value]) => value !== undefined,
          ),
        ),
      };
    }

    return this.userRepository.update(user.id, user);
  }

  async refreshToken(
    refreshTokenDto: RefreshTokenDto,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    let payload;
    try {
      payload = this.jwtTokenService.verifyRefreshToken(
        refreshTokenDto.refreshToken,
      );
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
    if (!payload?.jti) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.userRepository.findById(payload.sub);
    if (!user || user.accountStatus !== AccountStatus.ACTIVE) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const refreshToken = this.jwtTokenService.generateRefreshToken(user);
    const refreshPayload = this.jwtTokenService.decodeToken(refreshToken);
    if (!refreshPayload?.jti) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    let rotated = false;
    try {
      rotated = await this.refreshTokens.rotate(
        user.id,
        payload.jti,
        refreshPayload.jti,
        this.refreshTokens.ttlSeconds(refreshPayload),
      );
    } catch {
      rotated = false;
    }
    if (!rotated) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const accessToken = this.jwtTokenService.generateAccessToken(user);
    return { accessToken, refreshToken };
  }

  async logout(userId: string, dto: LogoutDto = {}) {
    if (dto.allSessions === true || !dto.refreshToken) {
      await this.refreshTokens.revokeAll(userId);
      return { success: true, message: 'Logged out successfully' };
    }

    try {
      const payload = this.jwtTokenService.verifyRefreshToken(dto.refreshToken);
      if (payload.sub !== userId || !payload.jti) {
        await this.refreshTokens.revokeAll(userId);
      } else {
        await this.refreshTokens.revoke(userId, payload.jti);
      }
    } catch {
      await this.refreshTokens.revokeAll(userId);
    }
    return { success: true, message: 'Logged out successfully' };
  }

  async getProfile(userId: string) {
    const user = await this.userRepository.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    const verifiedReports =
      await this.userRepository.verifiedReportCount(userId);
    return {
      id: user.id,
      phone: user.phone,
      displayName: user.displayName,
      role: user.role,
      accountStatus: user.accountStatus,
      lgas: user.metadata?.lgas || [],
      nationalAreas: user.metadata?.nationalAreas || [],
      verifiedReports,
      trustedContributor: verifiedReports >= 10,
      language: user.language,
    };
  }

  async assignResponderRole(
    actorId: string,
    userId: string,
    communityId: string,
  ): Promise<User> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.role === UserRole.RESPONDER && user.communityId === communityId) {
      throw new ConflictException(
        'User is already a responder for this community',
      );
    }

    user.role = UserRole.RESPONDER;
    user.communityId = communityId;

    const updated = await this.userRepository.update(user.id, user);
    await this.audit.record({
      actorId,
      action: 'identity.assign_responder',
      targetId: userId,
      metadata: { communityId },
    });
    return updated;
  }

  async assignModeratorRole(actorId: string, userId: string): Promise<User> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    user.role = UserRole.MODERATOR;
    const updated = await this.userRepository.update(user.id, user);
    await this.audit.record({
      actorId,
      action: 'identity.assign_moderator',
      targetId: userId,
    });
    return updated;
  }

  async assignCommunityAdminRole(
    actorId: string,
    userId: string,
    communityId: string,
  ): Promise<User> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    user.role = UserRole.COMMUNITY_ADMIN;
    user.communityId = communityId;
    const updated = await this.userRepository.update(user.id, user);
    await this.audit.record({
      actorId,
      action: 'identity.assign_community_admin',
      targetId: userId,
      metadata: { communityId },
    });
    return updated;
  }

  private async assertCanModerate(actorId: string, targetId: string) {
    if (actorId === targetId) {
      throw new ForbiddenException('You cannot moderate your own account');
    }
    const actor = await this.userRepository.findById(actorId);
    if (!actor) throw new NotFoundException('Actor not found');
    if (actor.role === UserRole.MODERATOR) {
      const target = await this.userRepository.findById(targetId);
      if (
        target &&
        [UserRole.MODERATOR, UserRole.SUPER_ADMIN].includes(target.role)
      ) {
        throw new ForbiddenException(
          'Moderators cannot moderate other moderators or super admins',
        );
      }
    }
  }

  async suspendUser(
    actorId: string,
    userId: string,
    reason?: string,
  ): Promise<User> {
    await this.assertCanModerate(actorId, userId);
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    user.accountStatus = AccountStatus.SUSPENDED;
    user.metadata = {
      ...user.metadata,
      suspensionReason: reason,
      suspendedAt: new Date(),
    };

    const updated = await this.userRepository.update(user.id, user);
    await this.refreshTokens.revokeAll(userId);
    await this.audit.record({
      actorId,
      action: 'identity.suspend',
      targetId: userId,
      reason,
    });
    return updated;
  }

  async banUser(
    actorId: string,
    userId: string,
    reason?: string,
  ): Promise<User> {
    await this.assertCanModerate(actorId, userId);
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    user.accountStatus = AccountStatus.BANNED;
    user.metadata = {
      ...user.metadata,
      banReason: reason,
      bannedAt: new Date(),
    };

    const updated = await this.userRepository.update(user.id, user);
    await this.refreshTokens.revokeAll(userId);
    await this.audit.record({
      actorId,
      action: 'identity.ban',
      targetId: userId,
      reason,
    });
    return updated;
  }

  async reactivateUser(actorId: string, userId: string): Promise<User> {
    await this.assertCanModerate(actorId, userId);
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    user.accountStatus = AccountStatus.ACTIVE;
    user.metadata = { ...user.metadata, reactivatedAt: new Date() };

    const updated = await this.userRepository.update(user.id, user);
    await this.audit.record({
      actorId,
      action: 'identity.reactivate',
      targetId: userId,
    });
    return updated;
  }

  async deactivateUser(userId: string): Promise<User> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    user.accountStatus = AccountStatus.DEACTIVATED;
    const updated = await this.userRepository.update(user.id, user);
    await this.refreshTokens.revokeAll(userId);
    return updated;
  }

  async exportAccount(userId: string) {
    const db = this.requireDataSource();
    return db.transaction(async (manager) => {
      const user = await manager.findOne(User, {
        where: { id: userId },
        select: {
          id: true,
          phone: true,
          displayName: true,
          role: true,
          accountStatus: true,
          language: true,
          communityId: true,
          createdAt: true,
          privacySettings: true,
          metadata: true,
        },
      });
      if (!user) throw new NotFoundException('User not found');

      const reports = await manager.find(Report, {
        where: { reporterId: userId },
        select: {
          id: true,
          category: true,
          description: true,
          observedAt: true,
          submittedAt: true,
          state: true,
          confirmationsCount: true,
          disputesCount: true,
          locationPrecision: true,
          metadata: true,
        },
        order: { submittedAt: 'DESC' },
      });

      const confirmations = await manager.find(Confirmation, {
        where: { userId },
        select: {
          id: true,
          reportIdOrIncidentId: true,
          confirmationOrDispute: true,
          firsthandFlag: true,
          createdAt: true,
        },
        order: { createdAt: 'DESC' },
      });

      const subscriptions = await manager.find(NotificationSubscription, {
        where: { userId },
        select: {
          category: true,
          latitude: true,
          longitude: true,
          areaOrRadius: true,
          priorityThreshold: true,
          quietHours: true,
        },
      });

      const pushDevices = await manager.find(WebPushDevice, {
        where: { userId },
        select: { id: true, createdAt: true },
      });

      const notifications = await manager.find(NotificationDelivery, {
        where: { recipientId: userId },
        select: {
          id: true,
          channel: true,
          provider: true,
          deliveryState: true,
          payload: true,
          createdAt: true,
        },
        order: { createdAt: 'DESC' },
      });

      const sosRequests = await manager.find(SOSRequest, {
        where: { requesterId: userId },
        select: {
          id: true,
          incidentType: true,
          message: true,
          locationLabel: true,
          locationSnapshot: true,
          createdAt: true,
          state: true,
        },
        order: { createdAt: 'DESC' },
      });

      const responders = await manager.find(Responder, {
        where: { userId },
        select: {
          userId: true,
          communityId: true,
          availabilityWindow: true,
          status: true,
        },
      });

      const locationPreferences = await manager.find(UserLocationPreference, {
        where: { userId },
        select: {
          userId: true,
          selectedArea: true,
          radius: true,
          permissionState: true,
          retentionPreference: true,
        },
      });

      return {
        exportedAt: new Date().toISOString(),
        profile: {
          id: user.id,
          phone: user.phone,
          displayName: user.displayName,
          role: user.role,
          accountStatus: user.accountStatus,
          language: user.language,
          communityId: user.communityId ?? null,
          createdAt: user.createdAt,
          lgas: user.metadata?.lgas ?? [],
          nationalAreas: user.metadata?.nationalAreas ?? [],
          privacySettings: user.privacySettings ?? null,
        },
        reports: reports.map((report) => ({
          id: report.id,
          category: report.category,
          description: report.description,
          observedAt: report.observedAt,
          submittedAt: report.submittedAt,
          state: report.state,
          confirmationsCount: report.confirmationsCount,
          disputesCount: report.disputesCount,
          locationPrecision: report.locationPrecision,
          metadata: this.sanitizeReportMetadata(report.metadata),
        })),
        confirmations: confirmations.map((confirmation) => ({
          id: confirmation.id,
          reportIdOrIncidentId: confirmation.reportIdOrIncidentId,
          confirmationOrDispute: confirmation.confirmationOrDispute,
          firsthandFlag: confirmation.firsthandFlag,
          createdAt: confirmation.createdAt,
        })),
        notificationSubscriptions: subscriptions.map((subscription) => ({
          category: subscription.category,
          latitude: subscription.latitude,
          longitude: subscription.longitude,
          areaOrRadius: subscription.areaOrRadius,
          priorityThreshold: subscription.priorityThreshold,
          quietHours: subscription.quietHours,
        })),
        pushDevices: pushDevices.map((device) => ({
          id: device.id,
          createdAt: device.createdAt,
        })),
        notifications: notifications.map((notification) => ({
          id: notification.id,
          channel: notification.channel,
          provider: notification.provider,
          deliveryState: notification.deliveryState,
          payload: notification.payload,
          createdAt: notification.createdAt,
        })),
        sosRequests: sosRequests.map((sos) => ({
          id: sos.id,
          category: sos.incidentType,
          status: sos.state,
          message: sos.message,
          locationLabel: sos.locationLabel,
          location: sos.locationSnapshot,
          createdAt: sos.createdAt,
        })),
        responderProfiles: responders.map((responder) => ({
          id: responder.userId,
          communityId: responder.communityId,
          availabilityWindow: responder.availabilityWindow,
          status: responder.status,
        })),
        locationPreferences: locationPreferences.map((preference) => ({
          userId: preference.userId,
          selectedArea: preference.selectedArea,
          radius: preference.radius,
          permissionState: preference.permissionState,
          retentionPreference: preference.retentionPreference,
        })),
      };
    });
  }

  async deleteAccount(
    userId: string,
    dto: DeleteAccountDto,
  ): Promise<{ success: true; message: string }> {
    const db = this.requireDataSource();
    await db.transaction(async (manager) => {
      const user = await manager.findOne(User, {
        where: { id: userId },
        select: { id: true, accountStatus: true },
      });
      if (!user || user.accountStatus !== AccountStatus.ACTIVE) {
        throw new NotFoundException('User not found');
      }

      const communityAdminCount = await manager.count(Community, {
        where: { adminId: userId },
      });
      if (communityAdminCount > 0) {
        throw new ConflictException(
          'Transfer community ownership before deleting this account.',
        );
      }

      const confirmations = await manager.find(Confirmation, {
        where: { userId },
        select: { reportIdOrIncidentId: true },
      });

      await manager.update(
        User,
        { id: userId },
        {
          phone: this.deletedPhone(userId),
          displayName: 'Deleted resident',
          language: 'en',
          communityId: null,
          privacySettings: null,
          metadata: { deletedAt: new Date().toISOString() },
          lastLoginAt: null,
          accountStatus: AccountStatus.DEACTIVATED,
        } as any,
      );

      await manager.delete(UserLocationPreference, { userId });
      await manager.delete(NotificationSubscription, { userId });
      await manager.delete(NotificationSubscriptionArea, { userId });
      await manager.delete(WebPushDevice, { userId });
      await manager.delete(NotificationDelivery, { recipientId: userId });
      await manager.delete(SOSRecipient, { recipientId: userId });
      await manager.delete(Responder, { userId });
      await manager.delete(Confirmation, { userId });

      for (const reportId of new Set(
        confirmations.map((item) => item.reportIdOrIncidentId),
      )) {
        const confirmationsCount = await manager.countBy(Confirmation, {
          reportIdOrIncidentId: reportId,
          confirmationOrDispute: 'confirm',
        });
        const disputesCount = await manager.countBy(Confirmation, {
          reportIdOrIncidentId: reportId,
          confirmationOrDispute: 'dispute',
        });
        await manager.update(
          Report,
          { id: reportId },
          { confirmationsCount, disputesCount },
        );
      }
    });

    await this.refreshTokens.revokeAll(userId);
    await this.audit.record({
      actorId: userId,
      action: 'identity.delete_account',
      targetId: userId,
      reason: dto.reason,
    });

    return { success: true, message: 'Account deleted' };
  }

  private requireDataSource(): DataSource {
    if (!this.db) throw new Error('DataSource is not available');
    return this.db;
  }

  private deletedPhone(userId: string): string {
    const digest = createHash('sha256')
      .update(userId)
      .digest('hex')
      .slice(0, 12);
    return `deleted:${digest}`;
  }

  private sanitizeReportMetadata(metadata: unknown): Record<string, unknown> {
    if (!metadata || typeof metadata !== 'object') return {};
    const allowed = [
      'areaName',
      'postcode',
      'postcodeArea',
      'postcodeDisplay',
      'postcodeSource',
      'postcodeVerified',
      'stateName',
      'lgaName',
      'localityName',
    ];
    return Object.fromEntries(
      allowed
        .filter((key) => (metadata as Record<string, unknown>)[key] !== undefined)
        .map((key) => [key, (metadata as Record<string, unknown>)[key]]),
    );
  }

  async validateUser(userId: string): Promise<User | null> {
    const user = await this.userRepository.findById(userId);
    if (!user || user.accountStatus !== AccountStatus.ACTIVE) {
      return null;
    }
    return user;
  }
}
