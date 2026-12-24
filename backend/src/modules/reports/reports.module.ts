import { ReportsRepository } from './repositories/reports.repository.js';
import { User } from '../identity/entities/user.entity.js';
import { Confirmation } from '../incidents/entities/confirmation.entity.js';
import { IdentityModule } from '../identity/identity.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PostcodeModule } from '../postcode/postcode.module.js';
import { GeographyModule } from '../geography/geography.module.js';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReportsController } from './controllers/reports.controller.js';
import { EvidenceController } from './controllers/evidence.controller.js';
import { ReportPageController } from './controllers/report-page.controller.js';
import { ReportsService } from './services/reports.service.js';
import { EvidenceService } from './services/evidence.service.js';
import { EvidenceScannerService } from './services/evidence-scanner.service.js';
import { ReportLifecycleService } from './services/report-lifecycle.service.js';
import { Report } from './entities/report.entity.js';
import { EvidenceAsset } from './entities/evidence-asset.entity.js';

@Module({
  imports: [
    IdentityModule,
    NotificationsModule,
    PostcodeModule,
    GeographyModule,
    TypeOrmModule.forFeature([Report, EvidenceAsset, User, Confirmation]),
  ],
  controllers: [ReportsController, EvidenceController, ReportPageController],
  providers: [
    ReportsService,
    ReportsRepository,
    EvidenceService,
    EvidenceScannerService,
    ReportLifecycleService,
  ],
  exports: [ReportsService, EvidenceScannerService],
})
export class ReportsModule {}
