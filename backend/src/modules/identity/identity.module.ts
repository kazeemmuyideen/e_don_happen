import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { User } from './entities/user.entity.js';
import { UserLocationPreference } from './entities/user-location-preference.entity.js';
import { AuthController } from './controllers/auth.controller.js';
import { AdminUsersController } from './controllers/admin-users.controller.js';
import { WhatsAppWebhookController } from './controllers/whatsapp-webhook.controller.js';
import { AuthService } from './services/auth.service.js';
import { AdminUsersService } from './services/admin-users.service.js';
import { OtpService } from './services/otp.service.js';
import { WhatsAppService } from './services/whatsapp.service.js';
import { WhatsAppCommandService } from './services/whatsapp-command.service.js';
import { SmsOtpService } from './services/sms-otp.service.js';
import { JwtTokenService } from './services/jwt.service.js';
import { RefreshTokenService } from './services/refresh-token.service.js';
import { UserRepository } from './repositories/user.repository.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';
import { RolesGuard } from './guards/roles.guard.js';
import { GeographyModule } from '../geography/geography.module.js';
import { getJwtSecret } from './utils/jwt-config.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, UserLocationPreference]),
    GeographyModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        secret: getJwtSecret(configService, 'JWT_SECRET'),
        signOptions: {
          expiresIn: configService.get('JWT_ACCESS_EXPIRY') || '15m',
        },
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [
    AuthController,
    AdminUsersController,
    WhatsAppWebhookController,
  ],
  providers: [
    AuthService,
    AdminUsersService,
    OtpService,
    WhatsAppService,
    WhatsAppCommandService,
    SmsOtpService,
    JwtTokenService,
    RefreshTokenService,
    UserRepository,
    JwtStrategy,
    RolesGuard,
  ],
  exports: [
    AuthService,
    UserRepository,
    JwtTokenService,
    RefreshTokenService,
    OtpService,
    RolesGuard,
    JwtStrategy,
    WhatsAppService,
  ],
})
export class IdentityModule {}
