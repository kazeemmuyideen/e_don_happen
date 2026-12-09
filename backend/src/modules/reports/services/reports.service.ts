import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Report } from '../entities/report.entity.js';
import { Confirmation } from '../../incidents/entities/confirmation.entity.js';
import { ReportsRepository } from '../repositories/reports.repository.js';
import {
  CreateReportDto,
  UpdateReportDto,
  ConfirmationDto,
} from '../dto/create-report.dto.js';
import {
  PUBLIC_REPORT_STATES,
  ReportState,
  VOTABLE_REPORT_STATES,
} from '../interfaces/report.interface.js';
import type {
  FeedPage,
  FeedQueryParams,
  MapPoint,
  MapPointsQueryParams,
  MyReportsQueryParams,
} from '../interfaces/report.interface.js';
import { decodeCursor, encodeCursor } from '../utils/report-cursor.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import {
  PostcodeAreaDetails,
  PostcodeService,
  PostcodeValidation,
} from '../../postcode/postcode.service.js';
import { formatPostcodeArea } from '../../postcode/utils/postcode.js';
import { GeographyService } from '../../geography/geography.service.js';
import type { ResolvedGeography } from '../../geography/interfaces/geography.interface.js';

@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(Report) private readonly reports: Repository<Report>,
    private readonly repository: ReportsRepository,
    private readonly db: DataSource,
    private readonly notifications: NotificationsService,
    private readonly postcode: PostcodeService,
    private readonly geography: GeographyService,
  ) {}

  async createReport(userId: string, dto: CreateReportDto) {
    if (dto.description.trim().length < 10)
      throw new BadRequestException(
        'Description needs at least 10 non-padding characters.',
      );
    if (dto.evidenceReferences?.length)
      this.assertEvidenceReferences(dto.evidenceReferences);
    const observedAt = dto.observedAt ? new Date(dto.observedAt) : new Date();
    if (observedAt.getTime() > Date.now() + 60000)
      throw new BadRequestException('Observed time cannot be in the future.');
    const postcode = dto.location.postcode
      ? await this.postcode.validateForReport(dto.location.postcode)
      : null;
    const geography = this.resolveGeography(dto.location, postcode);
    const [longitude, latitude] = this.resolveCoordinates(
      dto.location,
      postcode,
      geography,
    );
    const report = await this.db.transaction(async (manager) => {
      const report = await manager.save(
        Report,
        manager.create(Report, {
          reporterId: userId,
          category: dto.category,
          description: dto.description.trim(),
          observedAt,
          coordinatesOrArea: {
            type: 'Point',
            coordinates: [longitude, latitude],
          },
          locationPrecision:
            postcode?.source === 'nipost' ? 'approximate' : 'area',
          stateCode: geography.stateCode ?? null,
          lgaId: geography.lgaId ?? null,
          wardId: geography.wardId ?? null,
          evidenceReferences: [],
          metadata: this.buildMetadata(dto.location, postcode, geography),
          state: ReportState.UNVERIFIED,
        }),
      );
      await this.notifications.notifyReport(report, manager);
      return report;
    });
    return this.getReport(report.id);
  }

  async getReport(id: string) {
    const report = await this.repository.findById(id);
    if (!report || !PUBLIC_REPORT_STATES.includes(report.state as ReportState))
      throw new NotFoundException('Report not found');
    return this.present(report);
  }

  async getFeed(params: FeedQueryParams): Promise<any[] | FeedPage<any>> {
    if ((params.latitude === undefined) !== (params.longitude === undefined))
      throw new BadRequestException(
        'Latitude and longitude must be supplied together.',
      );
    if (params.cursor && params.offset !== undefined)
      throw new BadRequestException('Cursor and offset cannot be combined.');

    const cursor = params.cursor ? decodeCursor(params.cursor) : undefined;
    const page = await this.repository.findForFeed(
      this.normalizeGeographyFilters(params),
      cursor,
    );
    const counts = await this.repository.countVerifiedByReporterIds([
      ...new Set(page.reports.map((report) => report.reporterId)),
    ]);
    const items = await Promise.all(
      page.reports.map((report) =>
        this.present(report, counts.get(report.reporterId) ?? 0),
      ),
    );

    if (!cursor) return items;
    const last = items[items.length - 1];
    return {
      items,
      nextCursor:
        page.hasMore && last
          ? encodeCursor({
              submittedAt: new Date(last.submittedAt).toISOString(),
              id: last.id,
            })
          : null,
    };
  }

  async getMyReports(
    userId: string,
    params: MyReportsQueryParams,
  ): Promise<FeedPage<any>> {
    const cursor = params.cursor ? decodeCursor(params.cursor) : undefined;
    const page = await this.repository.findForReporter(userId, params, cursor);
    const verifiedReports = await this.reports.count({
      where: { reporterId: userId, state: ReportState.VERIFIED },
    });
    const items = await Promise.all(
      page.reports.map((report) => this.present(report, verifiedReports)),
    );
    const last = items[items.length - 1];
    return {
      items,
      nextCursor:
        page.hasMore && last
          ? encodeCursor({
              submittedAt: new Date(last.submittedAt).toISOString(),
              id: last.id,
            })
          : null,
    };
  }

  async getMapPoints(params: MapPointsQueryParams): Promise<MapPoint[]> {
    if ((params.latitude === undefined) !== (params.longitude === undefined))
      throw new BadRequestException(
        'Latitude and longitude must be supplied together.',
      );
    const rows = await this.repository.findMapPoints(
      this.normalizeGeographyFilters(params),
    );
    return rows.map((row) => ({
      id: row.id,
      latitude: Math.round(Number(row.lat) * 100) / 100,
      longitude: Math.round(Number(row.lng) * 100) / 100,
      category: row.category as MapPoint['category'],
      state: row.state as MapPoint['state'],
      stateCode: row.stateCode ?? undefined,
      lgaId: row.lgaId ?? undefined,
    }));
  }

  private async present(report: Report, verifiedReportCount?: number) {
    const verifiedReports =
      verifiedReportCount ??
      (await this.reports.count({
        where: { reporterId: report.reporterId, state: ReportState.VERIFIED },
      }));
    return {
      id: report.id,
      category: report.category,
      description: report.description,
      reporterId: report.reporterId,
      observedAt: report.observedAt,
      submittedAt: report.submittedAt,
      areaName:
        report.metadata?.areaName ||
        report.metadata?.lgaName ||
        report.metadata?.stateName ||
        'Nigeria',
      stateCode: report.stateCode ?? report.metadata?.stateCode,
      stateName: report.metadata?.stateName,
      lgaId: report.lgaId ?? report.metadata?.lgaId,
      lgaName: report.metadata?.lgaName,
      wardId: report.wardId ?? report.metadata?.wardId,
      wardName: report.metadata?.wardName,
      postcodeArea:
        report.metadata?.postcodeArea ||
        (report.metadata?.postcode
          ? formatPostcodeArea(report.metadata.postcode)
          : undefined),
      postcodeVerified: report.metadata?.postcodeSource === 'nipost',
      locationPrecision: report.locationPrecision,
      coordinates: {
        type: 'Point',
        coordinates: report.coordinatesOrArea.coordinates.map(
          (n) => Math.round(n * 100) / 100,
        ),
      },
      state: report.state,
      confirmationsCount: report.confirmationsCount,
      disputesCount: report.disputesCount,
      reporter: {
        id: report.reporterId,
        displayName: report.reporter?.displayName || 'Resident',
        verifiedReports,
        trustedContributor: verifiedReports >= 10,
      },
    };
  }

  private assertEvidenceReferences(references: string[]) {
    if (references.length > 10)
      throw new BadRequestException(
        'A report can reference at most 10 evidence items.',
      );
    for (const reference of references) {
      const trimmed = reference.trim();
      if (!trimmed || trimmed.length > 500)
        throw new BadRequestException(
          'Evidence references must be 1-500 characters.',
        );
    }
  }

  private buildMetadata(
    location: {
      areaName?: string;
      postcode?: string;
      stateCode?: string;
      lgaId?: string;
      wardId?: string;
    },
    postcode:
      (PostcodeValidation & { area: PostcodeAreaDetails | null }) | null,
    geography: ResolvedGeography,
  ) {
    const area =
      postcode?.area?.localityName ||
      postcode?.area?.lgaName ||
      location.areaName ||
      geography.lgaName ||
      geography.stateName ||
      'Selected area';
    return {
      areaName: area,
      ...(geography.stateCode && {
        stateCode: geography.stateCode,
        stateName: geography.stateName,
      }),
      ...(geography.lgaId && {
        lgaId: geography.lgaId,
        lgaName: geography.lgaName,
      }),
      ...(geography.wardId && {
        wardId: geography.wardId,
        wardName: geography.wardName,
      }),
      ...(postcode && {
        postcode: postcode.postcode,
        postcodeArea: formatPostcodeArea(postcode.postcode),
        postcodeDisplay: postcode.display,
        postcodeSource: postcode.source,
        postcodeVerified: postcode.source === 'nipost',
        ...(postcode.area?.stateName && {
          stateName: postcode.area.stateName,
        }),
        ...(postcode.area?.lgaName && { lgaName: postcode.area.lgaName }),
        ...(postcode.area?.localityName && {
          localityName: postcode.area.localityName,
        }),
        ...(postcode.area?.address && { address: postcode.area.address }),
      }),
    };
  }

  private normalizeGeographyFilters<
    T extends { stateCode?: string; lgaId?: string; wardId?: string },
  >(params: T): T {
    if (!params.stateCode && !params.lgaId && !params.wardId) return params;
    const resolved = this.geography.resolveLocation(params);
    return {
      ...params,
      stateCode: resolved.stateCode,
      lgaId: resolved.lgaId,
      wardId: resolved.wardId,
    };
  }

  private resolveGeography(
    location: {
      latitude?: number;
      longitude?: number;
      stateCode?: string;
      lgaId?: string;
      wardId?: string;
    },
    postcode:
      (PostcodeValidation & { area: PostcodeAreaDetails | null }) | null,
  ): ResolvedGeography {
    if (location.stateCode || location.lgaId || location.wardId)
      return this.geography.resolveLocation(location);

    if (postcode?.area?.stateName) {
      const state = this.geography.findStateByName(postcode.area.stateName);
      if (state) {
        const lga = postcode.area.lgaName
          ? this.geography.findLgaByName(state.code, postcode.area.lgaName)
          : undefined;
        return this.geography.resolveLocation({
          stateCode: state.code,
          ...(lga && { lgaId: lga.id }),
        });
      }
    }

    if (location.latitude !== undefined && location.longitude !== undefined) {
      const lga = this.geography.nearestLga(
        location.latitude,
        location.longitude,
      );
      if (lga) return this.geography.resolveLocation({ lgaId: lga.id });
    }

    return {};
  }

  private resolveCoordinates(
    location: { latitude?: number; longitude?: number },
    postcode:
      (PostcodeValidation & { area: PostcodeAreaDetails | null }) | null,
    geography: ResolvedGeography,
  ): [number, number] {
    if (
      (location.latitude === undefined) !==
      (location.longitude === undefined)
    )
      throw new BadRequestException(
        'Latitude and longitude must be supplied together.',
      );
    const latitude =
      location.latitude ??
      postcode?.coordinates?.latitude ??
      geography.latitude;
    const longitude =
      location.longitude ??
      postcode?.coordinates?.longitude ??
      geography.longitude;
    if (latitude === undefined || longitude === undefined)
      throw new BadRequestException(
        'Provide coordinates, a postcode, or an LGA/state from the geography API.',
      );
    return [longitude, latitude];
  }

  async updateReport(userId: string, id: string, dto: UpdateReportDto) {
    const report = await this.reports.findOneBy({ id });
    if (!report) throw new NotFoundException('Report not found');
    if (report.reporterId !== userId)
      throw new ForbiddenException('You can only update your own reports');
    if (report.state !== ReportState.UNVERIFIED)
      throw new BadRequestException(
        'Reviewed reports cannot be edited. Submit an update as a new report.',
      );
    if (dto.description !== undefined && dto.description.trim().length < 10)
      throw new BadRequestException(
        'Description needs at least 10 non-padding characters.',
      );
    if (dto.evidenceReferences?.length)
      this.assertEvidenceReferences(dto.evidenceReferences);
    if (dto.description !== undefined)
      report.description = dto.description.trim();
    if (dto.category) report.category = dto.category;
    if (dto.location) {
      const postcode = dto.location.postcode
        ? await this.postcode.validateForReport(dto.location.postcode)
        : null;
      const geography = this.resolveGeography(dto.location, postcode);
      const [longitude, latitude] = this.resolveCoordinates(
        dto.location,
        postcode,
        geography,
      );
      report.coordinatesOrArea = {
        type: 'Point',
        coordinates: [longitude, latitude],
      };
      report.stateCode = geography.stateCode ?? report.stateCode;
      report.lgaId = geography.lgaId ?? report.lgaId;
      report.wardId = geography.wardId ?? report.wardId;
      report.metadata = {
        ...report.metadata,
        ...this.buildMetadata(dto.location, postcode, geography),
      };
    }
    if (dto.observedAt) {
      if (new Date(dto.observedAt).getTime() > Date.now() + 60000)
        throw new BadRequestException('Observed time cannot be in the future.');
      report.observedAt = new Date(dto.observedAt);
    }
    await this.reports.save(report);
    return this.getReport(id);
  }

  async addConfirmation(userId: string, dto: ConfirmationDto) {
    if (dto.action === 'confirm' && dto.firsthand !== true)
      throw new BadRequestException(
        'Confirm only what you witnessed firsthand.',
      );
    await this.db.transaction(async (manager) => {
      const report = await manager.findOne(Report, {
        where: { id: dto.reportId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!report) throw new NotFoundException('Report not found');
      if (report.reporterId === userId)
        throw new ForbiddenException('You cannot vote on your own report.');
      if (!VOTABLE_REPORT_STATES.includes(report.state as ReportState))
        throw new BadRequestException('This report is closed for voting.');
      const key = { userId, reportIdOrIncidentId: dto.reportId };
      const existing = await manager.findOneBy(Confirmation, key);
      if (existing) {
        existing.confirmationOrDispute = dto.action;
        existing.firsthandFlag = dto.firsthand || false;
        await manager.save(existing);
      } else {
        await manager.save(
          Confirmation,
          manager.create(Confirmation, {
            ...key,
            confirmationOrDispute: dto.action,
            firsthandFlag: dto.firsthand || false,
          }),
        );
      }
      report.confirmationsCount = await manager.countBy(Confirmation, {
        reportIdOrIncidentId: report.id,
        confirmationOrDispute: 'confirm',
      });
      report.disputesCount = await manager.countBy(Confirmation, {
        reportIdOrIncidentId: report.id,
        confirmationOrDispute: 'dispute',
      });
      // Votes indicate community confidence; only moderators can verify a report.
      if (report.state !== ReportState.VERIFIED) {
        report.state =
          report.disputesCount > 0
            ? ReportState.DISPUTED
            : report.confirmationsCount >= 2
              ? ReportState.CORROBORATED
              : ReportState.UNVERIFIED;
      }
      await manager.save(report);
    });
    return this.getReport(dto.reportId);
  }

  async deleteReport(userId: string, id: string) {
    const report = await this.reports.findOneBy({ id });
    if (!report) throw new NotFoundException('Report not found');
    if (report.reporterId !== userId)
      throw new ForbiddenException('You can only delete your own reports');
    await this.reports.update(id, { state: ReportState.REMOVED });
  }
}
