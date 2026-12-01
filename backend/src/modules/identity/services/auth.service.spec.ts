import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { AccountStatus, UserRole } from '../interfaces/identity.interface.js';

describe('AuthService sessions and OTP privacy', () => {
  const user = {
    id: 'user-1',
    phone: '+2348012345678',
    displayName: 'User',
    role: UserRole.RESIDENT,
    accountStatus: AccountStatus.ACTIVE,
    communityId: undefined,
    metadata: {},
    privacySettings: {},
  };

  let users: any;
  let otp: any;
  let jwt: any;
  let audit: any;
  let refreshTokens: any;
  let service: AuthService;

  beforeEach(() => {
    users = {
      findByPhone: vi.fn().mockResolvedValue(null),
      findById: vi.fn().mockResolvedValue({ ...user }),
      create: vi.fn().mockImplementation(async (value) => ({
        ...user,
        ...value,
      })),
      update: vi.fn().mockImplementation(async (_id, value) => value),
      updateLastLogin: vi.fn().mockResolvedValue(undefined),
    };
    otp = {
      sendOtp: vi.fn().mockResolvedValue({ success: true, message: 'provider' }),
      verifyOtp: vi
        .fn()
        .mockResolvedValue({ success: true, message: 'Phone verified.' }),
    };
    jwt = {
      generateAccessToken: vi.fn(() => 'access-token'),
      generateRefreshToken: vi.fn(() => 'refresh-token'),
      verifyRefreshToken: vi.fn(() => ({
        sub: 'user-1',
        jti: 'old-jti',
        exp: Math.floor(Date.now() / 1000) + 3600,
      })),
      decodeToken: vi.fn(() => ({
        sub: 'user-1',
        jti: 'new-jti',
        exp: Math.floor(Date.now() / 1000) + 3600,
      })),
    };
    audit = { record: vi.fn().mockResolvedValue(undefined) };
    refreshTokens = {
      issue: vi.fn().mockResolvedValue(undefined),
      rotate: vi.fn().mockResolvedValue(true),
      revoke: vi.fn().mockResolvedValue(true),
      revokeAll: vi.fn().mockResolvedValue(1),
      ttlSeconds: vi.fn(() => 3600),
    };
    service = new AuthService(users, otp, jwt, audit, refreshTokens);
  });

  it('returns the same generic send response for active and inactive accounts', async () => {
    const active = await service.sendOtp({ phone: '+2348012345678' });
    expect(otp.sendOtp).toHaveBeenCalledTimes(1);

    users.findByPhone.mockResolvedValue({
      ...user,
      accountStatus: AccountStatus.SUSPENDED,
    });
    const inactive = await service.sendOtp({ phone: '+2348012345678' });

    expect(inactive).toEqual(active);
    expect(inactive.message).not.toMatch(/inactive|suspended|banned|deactivated/i);
    expect(otp.sendOtp).toHaveBeenCalledTimes(1);
  });

  it('does not disclose account status on OTP verification failure', async () => {
    otp.verifyOtp.mockResolvedValue({ success: false, message: 'Invalid code.' });
    await expect(
      service.verifyOtpAndLogin({ phone: '+2348012345678', otp: '123456' }),
    ).rejects.toMatchObject({
      message: expect.not.stringMatching(/inactive|suspended|banned|deactivated/i),
    });

    otp.verifyOtp.mockResolvedValue({ success: true, message: 'verified' });
    users.findByPhone.mockResolvedValue({
      ...user,
      accountStatus: AccountStatus.BANNED,
    });
    await expect(
      service.verifyOtpAndLogin({ phone: '+2348012345678', otp: '123456' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('registers a hashed refresh JTI when a session starts', async () => {
    const result = await service.verifyOtpAndLogin({
      phone: '+2348012345678',
      otp: '123456',
    });

    expect(result.refreshToken).toBe('refresh-token');
    expect(refreshTokens.issue).toHaveBeenCalledWith('user-1', 'new-jti', 3600);
  });

  it('rotates the refresh token and rejects old tokens on reuse', async () => {
    const first = await service.refreshToken({ refreshToken: 'refresh-token' });
    expect(first).toMatchObject({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
    });
    expect(refreshTokens.rotate).toHaveBeenCalledWith(
      'user-1',
      'old-jti',
      'new-jti',
      3600,
    );

    refreshTokens.rotate.mockResolvedValue(false);
    await expect(
      service.refreshToken({ refreshToken: 'refresh-token' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('revokes all sessions on logout when no refresh token is supplied', async () => {
    await expect(service.logout('user-1', {})).resolves.toMatchObject({
      success: true,
    });
    expect(refreshTokens.revokeAll).toHaveBeenCalledWith('user-1');
    expect(refreshTokens.revoke).not.toHaveBeenCalled();
  });

  it('revokes only the current session on explicit logout with a token', async () => {
    await service.logout('user-1', { refreshToken: 'refresh-token' });
    expect(refreshTokens.revoke).toHaveBeenCalledWith('user-1', 'old-jti');
    expect(refreshTokens.revokeAll).not.toHaveBeenCalled();
  });

  it('revokes all sessions on suspend, ban and deactivation', async () => {
    await service.suspendUser('actor-1', 'user-1', 'abuse');
    await service.banUser('actor-1', 'user-1', 'abuse');
    await service.deactivateUser('user-1');

    expect(refreshTokens.revokeAll).toHaveBeenCalledTimes(3);
    expect(refreshTokens.revokeAll).toHaveBeenCalledWith('user-1');
  });
});
