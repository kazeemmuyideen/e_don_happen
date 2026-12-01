import { Test, TestingModule } from '@nestjs/testing';
import { ExecutionContext, INestApplication } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import request from 'supertest';
import { RolesGuard } from '../modules/identity/guards/roles.guard.js';
import { UserRole } from '../modules/identity/interfaces/identity.interface.js';
import { ModerationController } from '../modules/moderation/moderation.controller.js';
import { ModerationService } from '../modules/moderation/moderation.service.js';
import { SosController } from '../modules/sos/sos.controller.js';
import { SosService } from '../modules/sos/sos.service.js';
import { CommunityController } from '../modules/community/community.controller.js';
import { CommunityService } from '../modules/community/community.service.js';
import { BillingController } from '../modules/billing/billing.controller.js';
import { BillingService } from '../modules/billing/billing.service.js';
import { NotificationsController } from '../modules/notifications/notifications.controller.js';
import { NotificationsService } from '../modules/notifications/notifications.service.js';
import { IncidentsController } from '../modules/incidents/incidents.controller.js';
import { IncidentsService } from '../modules/incidents/incidents.service.js';

describe('Route ID validation', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [
        ModerationController,
        SosController,
        CommunityController,
        BillingController,
        NotificationsController,
        IncidentsController,
      ],
      providers: [
        RolesGuard,
        { provide: ModerationService, useValue: { getAction: vi.fn() } },
        { provide: SosService, useValue: { get: vi.fn() } },
        { provide: CommunityService, useValue: { get: vi.fn() } },
        { provide: BillingService, useValue: { get: vi.fn() } },
        { provide: NotificationsService, useValue: { getDelivery: vi.fn() } },
        { provide: IncidentsService, useValue: { get: vi.fn() } },
      ],
    })
      .overrideGuard(AuthGuard('jwt'))
      .useValue({
        canActivate: (context: ExecutionContext) => {
          context.switchToHttp().getRequest().user = {
            id: 'admin-1',
            role: UserRole.SUPER_ADMIN,
          };
          return true;
        },
      })
      .compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it.each([
    '/api/moderation/actions/not-a-uuid',
    '/api/sos/not-a-uuid',
    '/api/communities/not-a-uuid',
    '/api/billing/subscriptions/not-a-uuid',
    '/api/notifications/deliveries/not-a-uuid',
    '/api/incidents/not-a-uuid',
  ])('rejects a malformed ID on %s with 400', async (path) => {
    await request(app.getHttpServer()).get(path).expect(400);
  });

  it('accepts a well-formed UUID', async () => {
    await request(app.getHttpServer())
      .get('/api/incidents/11111111-1111-4111-8111-111111111111')
      .expect(200);
  });
});
