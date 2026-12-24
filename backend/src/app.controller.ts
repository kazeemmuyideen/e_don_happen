import {
  Body,
  Controller,
  Get,
  Inject,
  Logger,
  Post,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '@nestjs/passport';
import { timingSafeEqual } from 'node:crypto';
import { DataSource } from 'typeorm';
import type { Redis } from 'ioredis';
import type { Request } from 'express';
import { AppService } from './app.service.js';
import { ClientErrorDto } from './common/dto/client-error.dto.js';
import { getMetricsSnapshot } from './common/request-metrics.middleware.js';
import { REDIS_CLIENT } from './redis/redis.module.js';
import { RolesGuard } from './modules/identity/guards/roles.guard.js';
import { Roles } from './modules/identity/decorators/roles.decorator.js';
import { UserRole } from './modules/identity/interfaces/identity.interface.js';

@Controller()
export class AppController {
  private readonly logger = new Logger(AppController.name);

  constructor(
    private readonly appService: AppService,
    private readonly db: DataSource,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly config: ConfigService,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  async health() {
    try {
      await this.db.query('SELECT 1');
    } catch {
      throw new ServiceUnavailableException({
        status: 'error',
        database: 'down',
        timestamp: new Date().toISOString(),
      });
    }
    return {
      status: 'ok',
      database: 'up',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  @Post('client-errors')
  clientErrors(@Body() dto: ClientErrorDto) {
    const events = dto.events?.length
      ? dto.events
      : dto.message
        ? [{ message: dto.message, url: dto.url, stack: dto.stack }]
        : [];
    for (const item of events.slice(0, 20)) {
      this.logger.warn(
        JSON.stringify({
          event: 'client.error',
          message: item.message,
          url: item.url,
          stack: item.stack,
        }),
      );
    }
    return { ok: true };
  }

  @Get('metrics')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.COMMUNITY_ADMIN, UserRole.SUPER_ADMIN)
  metrics() {
    return getMetricsSnapshot();
  }

  @Get('ready')
  async ready(@Req() req: Request) {
    this.assertOperationsToken(req);
    let database = 'up';
    let redis = 'up';
    try {
      await this.db.query('SELECT 1');
    } catch {
      database = 'down';
    }
    try {
      await this.redis.ping();
    } catch {
      redis = 'down';
    }
    if (database === 'down' || redis === 'down') {
      throw new ServiceUnavailableException({
        status: 'error',
        database,
        redis,
        timestamp: new Date().toISOString(),
      });
    }
    return {
      status: 'ok',
      database,
      redis,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  private assertOperationsToken(req: Request) {
    const expected = this.config.get<string>('operationsToken');
    if (!expected) return;

    const provided =
      req.headers['x-operations-token'] ??
      req.headers.authorization?.replace(/^Bearer\s+/i, '');
    const received = Array.isArray(provided) ? provided[0] : provided;
    const actual = Buffer.from(received ?? '');
    const secret = Buffer.from(expected);
    if (
      actual.length !== secret.length ||
      !timingSafeEqual(actual, secret)
    ) {
      throw new UnauthorizedException('Invalid operations token');
    }
  }
}
