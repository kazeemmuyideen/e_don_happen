import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { UserRepository } from '../repositories/user.repository.js';
import { OtpService } from './otp.service.js';
import { JwtTokenService } from './jwt.service.js';
import { RefreshTokenService } from './refresh-token.service.js';
import { User } from '../entities/user.entity.js';
import { UserRole, AccountStatus } from '../interfaces/identity.interface.js';
import type { LoginResponseDto } from '../interfaces/identity.interface.js';
import {
  SendOtpDto,
  VerifyOtpDto,
  CompleteProfileDto,
  UpdateProfileDto,
  RefreshTokenDto,
  LogoutDto,
} from '../dto/auth.dto.js';
import { normalizePhone } from '../utils/phone.js';
import { AuditService } from '../../audit/audit.service.js';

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
    if (updateProfileDto.lgas)
      user.metadata = { ...user.metadata, lgas: updateProfileDto.lgas };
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

  async validateUser(userId: string): Promise<User | null> {
    const user = await this.userRepository.findById(userId);
    if (!user || user.accountStatus !== AccountStatus.ACTIVE) {
      return null;
    }
    return user;
  }
}
