import { Test, TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import {
  ExecutionContext,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '@nestjs/passport';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { REDIS_CLIENT } from './redis/redis.module.js';
import { RolesGuard } from './modules/identity/guards/roles.guard.js';
import { UserRole } from './modules/identity/interfaces/identity.interface.js';

describe('AppController', () => {
  let appController: AppController;
  let dataSource: any;
  let redis: any;
  let config: any;

  beforeEach(async () => {
    dataSource = { query: vi.fn().mockResolvedValue([{ '?column?': 1 }]) };
    redis = { ping: vi.fn().mockResolvedValue('PONG') };
    config = { get: vi.fn(() => undefined) };
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        AppService,
        { provide: DataSource, useValue: dataSource },
        { provide: REDIS_CLIENT, useValue: redis },
        { provide: ConfigService, useValue: config },
        RolesGuard,
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  afterEach(() => vi.clearAllMocks());

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(appController.getHello()).toBe('Hello World!');
    });
  });

  describe('health', () => {
    it('reports database connectivity', async () => {
      const result = await appController.health();

      expect(dataSource.query).toHaveBeenCalledWith('SELECT 1');
      expect(result.status).toBe('ok');
      expect(result.database).toBe('up');
      expect(result.uptimeSeconds).toBeGreaterThanOrEqual(0);
    });

    it('returns 503 when the database is unreachable', async () => {
      dataSource.query.mockRejectedValue(new Error('connection refused'));

      await expect(appController.health()).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
    });
  });

  describe('metrics', () => {
    let app: INestApplication;
    let currentUser: { id: string; role: UserRole } | undefined;

    beforeEach(async () => {
      currentUser = undefined;
      const module: TestingModule = await Test.createTestingModule({
        controllers: [AppController],
        providers: [
          AppService,
          { provide: DataSource, useValue: dataSource },
          { provide: REDIS_CLIENT, useValue: redis },
          { provide: ConfigService, useValue: config },
          RolesGuard,
        ],
      })
        .overrideGuard(AuthGuard('jwt'))
        .useValue({
          canActivate: (context: ExecutionContext) => {
            if (!currentUser) throw new UnauthorizedException();
            context.switchToHttp().getRequest().user = currentUser;
            return true;
          },
        })
        .compile();
      app = module.createNestApplication();
      app.setGlobalPrefix('api');
      await app.init();
    });

    afterEach(async () => {
      await app.close();
    });

    it('rejects unauthenticated callers', async () => {
      await request(app.getHttpServer()).get('/api/metrics').expect(401);
    });

    it('rejects authenticated non-admins', async () => {
      currentUser = { id: 'user-1', role: UserRole.RESIDENT };
      await request(app.getHttpServer()).get('/api/metrics').expect(403);
    });

    it.each([UserRole.COMMUNITY_ADMIN, UserRole.SUPER_ADMIN])(
      'allows %s to read metrics',
      async (role) => {
        currentUser = { id: 'admin-1', role };
        const response = await request(app.getHttpServer())
          .get('/api/metrics')
          .expect(200);

        expect(response.body).toMatchObject({
          requests: expect.any(Object),
          latencyMs: expect.any(Object),
        });
      },
    );
  });

  describe('ready', () => {
    it('reports database and Redis connectivity', async () => {
      const result = await appController.ready({ headers: {} } as any);
      expect(result.status).toBe('ok');
      expect(result.redis).toBe('up');
      expect(redis.ping).toHaveBeenCalled();
    });

    it('returns 503 when Redis is unreachable', async () => {
      redis.ping.mockRejectedValue(new Error('redis down'));
      await expect(
        appController.ready({ headers: {} } as any),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

    it('allows unauthenticated detailed checks when no operations token is configured', async () => {
      await expect(
        appController.ready({ headers: {} } as any),
      ).resolves.toMatchObject({ status: 'ok' });
    });

    it('requires the operations token when configured', async () => {
      config.get.mockImplementation((key: string) =>
        key === 'operationsToken' ? 'internal-secret' : undefined,
      );
      const guarded = new AppController(
        new AppService(),
        dataSource,
        redis,
        config,
      );

      await expect(
        guarded.ready({ headers: {} } as any),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(
        guarded.ready({
          headers: { 'x-operations-token': 'wrong-secret' },
        } as any),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(
        guarded.ready({
          headers: { 'x-operations-token': 'internal-secret' },
        } as any),
      ).resolves.toMatchObject({ status: 'ok' });
      await expect(
        guarded.ready({
          headers: { authorization: 'Bearer internal-secret' },
        } as any),
      ).resolves.toMatchObject({ status: 'ok' });
    });
  });
});
