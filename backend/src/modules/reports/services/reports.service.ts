import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, EntityManager } from 'typeorm';
import { Report } from '../entities/report.entity.js';
import { Confirmation } from '../../incidents/entities/confirmation.entity.js';
import { User } from '../../identity/entities/user.entity.js';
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

interface PresentViewer {
  id?: string;
  confirmations: Map<string, Confirmation>;
}

@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(Report) private readonly reports: Repository<Report>,
    @InjectRepository(Confirmation)
    private readonly confirmations: Repository<Confirmation>,
    @InjectRepository(User) private readonly users: Repository<User>,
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
          anonymous: dto.anonymous === true,
        }),
      );
      await this.notifications.notifyReport(report, manager);
      return report;
    });
    return this.getReport(report.id);
  }

  async getReport(id: string, viewerId?: string) {
    const report = await this.repository.findById(id);
    if (!report || !PUBLIC_REPORT_STATES.includes(report.state as ReportState))
      throw new NotFoundException('Report not found');
    const viewer = await this.buildViewer(viewerId, [report.id]);
    return this.present(report, undefined, viewer);
  }

  async getFeed(params: FeedQueryParams, viewerId?: string): Promise<any[] | FeedPage<any>> {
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
    const viewer = await this.buildViewer(
      viewerId,
      page.reports.map((report) => report.id),
    );
    const items = await Promise.all(
      page.reports.map((report) =>
        this.present(report, counts.get(report.reporterId) ?? 0, viewer),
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
    const viewer = await this.buildViewer(
      userId,
      page.reports.map((report) => report.id),
    );
    const items = await Promise.all(
      page.reports.map((report) =>
        this.present(report, verifiedReports, viewer),
      ),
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

  private async buildViewer(
    viewerId: string | undefined,
    reportIds: string[],
  ): Promise<PresentViewer | undefined> {
    if (!viewerId) return undefined;
    const viewer: PresentViewer = { id: viewerId, confirmations: new Map() };
    if (reportIds.length) {
      const rows = await this.confirmations.find({
        where: {
          userId: viewerId,
          reportIdOrIncidentId: In(reportIds),
        },
      });
      for (const row of rows)
        viewer.confirmations.set(row.reportIdOrIncidentId, row);
    }
    return viewer;
  }

  private async present(
    report: Report,
    verifiedReportCount?: number,
    viewer?: PresentViewer,
  ) {
    const isOwner = Boolean(viewer?.id && viewer.id === report.reporterId);
    const hideIdentity = report.anonymous && !isOwner;
    const viewerConfirmation = viewer?.confirmations?.get(report.id);
    const verifiedReports = hideIdentity
      ? 0
      : (verifiedReportCount ??
        (await this.reports.count({
          where: { reporterId: report.reporterId, state: ReportState.VERIFIED },
        })));
    return {
      id: report.id,
      category: report.category,
      description: report.description,
      reporterId: hideIdentity ? null : report.reporterId,
      anonymous: report.anonymous,
      observedAt: report.observedAt,
      submittedAt: report.submittedAt,
      areaName:
        report.metadata?.areaName ||
        report.metadata?.lgaName ||
        report.metadata?.stateName ||
        'Lagos',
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
      viewerConfirmed:
        viewerConfirmation?.confirmationOrDispute === 'confirm' || undefined,
      viewerConfirmedAt:
        viewerConfirmation?.confirmationOrDispute === 'confirm'
          ? viewerConfirmation.createdAt
          : undefined,
      reporter: hideIdentity
        ? {
            id: null,
            displayName: 'Anonymous resident',
            verifiedReports: 0,
            trustedContributor: false,
          }
        : {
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
      await this.applyVote(
        manager,
        report,
        userId,
        dto.action,
        dto.firsthand || false,
      );
    });
    return this.getReport(dto.reportId, userId);
  }

  async recheckReport(userId: string, id: string) {
    await this.db.transaction(async (manager) => {
      const report = await manager.findOne(Report, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!report) throw new NotFoundException('Report not found');
      if (report.reporterId === userId)
        throw new ForbiddenException('You cannot recheck your own report.');
      if (!VOTABLE_REPORT_STATES.includes(report.state as ReportState))
        throw new BadRequestException('This report is closed for voting.');
      await this.applyVote(manager, report, userId, 'confirm', true, true);
    });
    return this.getReport(id, userId);
  }

  private async applyVote(
    manager: EntityManager,
    report: Report,
    userId: string,
    action: 'confirm' | 'dispute',
    firsthand: boolean,
    refreshTimestamp = false,
  ) {
    const key = { userId, reportIdOrIncidentId: report.id };
    const existing = await manager.findOneBy(Confirmation, key);
    if (existing) {
      existing.confirmationOrDispute = action;
      existing.firsthandFlag = firsthand;
      if (refreshTimestamp) existing.createdAt = new Date();
      await manager.save(existing);
    } else {
      await manager.save(
        Confirmation,
        manager.create(Confirmation, {
          ...key,
          confirmationOrDispute: action,
          firsthandFlag: firsthand,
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
  }

  async leaderboard(params: {
    lgaId?: string;
    stateCode?: string;
    days?: number;
    limit?: number;
  }) {
    const days = Math.min(Math.max(params.days ?? 7, 1), 30);
    const limit = Math.min(Math.max(params.limit ?? 10, 1), 25);
    const since = new Date(Date.now() - days * 86_400_000);

    const verifiedParams: unknown[] = [since];
    let verifiedWhere = `state = 'verified' AND submitted_at >= $1 AND anonymous = false`;
    const confirmParams: unknown[] = [since];
    let confirmWhere = `c.created_at >= $1 AND c.confirmation_or_dispute = 'confirm'`;
    if (params.lgaId) {
      verifiedParams.push(params.lgaId);
      verifiedWhere += ` AND lga_id = $${verifiedParams.length}`;
      confirmParams.push(params.lgaId);
      confirmWhere += ` AND r.lga_id = $${confirmParams.length}`;
    } else if (params.stateCode) {
      verifiedParams.push(params.stateCode);
      verifiedWhere += ` AND state_code = $${verifiedParams.length}`;
      confirmParams.push(params.stateCode);
      confirmWhere += ` AND r.state_code = $${confirmParams.length}`;
    }

    const verified = await this.db.query(
      `SELECT reporter_id AS "userId", COUNT(*)::int AS "verifiedCount"
       FROM reports
       WHERE ${verifiedWhere}
       GROUP BY reporter_id`,
      verifiedParams,
    );
    const confirms = await this.db.query(
      `SELECT c.user_id AS "userId", COUNT(*)::int AS "confirmCount"
       FROM confirmations c
       INNER JOIN reports r ON r.id = c.report_id_or_incident_id
       WHERE ${confirmWhere}
       GROUP BY c.user_id`,
      confirmParams,
    );

    const byUser = new Map<
      string,
      { verifiedReports: number; confirmations: number; score: number }
    >();
    const touch = (userId: string) => {
      if (!byUser.has(userId))
        byUser.set(userId, { verifiedReports: 0, confirmations: 0, score: 0 });
      return byUser.get(userId)!;
    };
    for (const row of verified) {
      const entry = touch(row.userId);
      entry.verifiedReports = row.verifiedCount;
      entry.score += row.verifiedCount * 3;
    }
    for (const row of confirms) {
      const entry = touch(row.userId);
      entry.confirmations = row.confirmCount;
      entry.score += row.confirmCount;
    }

    const ranked = [...byUser.entries()]
      .sort((a, b) => b[1].score - a[1].score || a[0].localeCompare(b[0]))
      .slice(0, limit);
    const users = ranked.length
      ? await this.users.find({
          where: { id: In(ranked.map(([id]) => id)) },
        })
      : [];
    const names = new Map(users.map((user) => [user.id, user.displayName]));

    return {
      windowDays: days,
      items: ranked.map(([userId, entry], index) => ({
        rank: index + 1,
        userId,
        displayName: names.get(userId) || 'Resident',
        score: entry.score,
        verifiedReports: entry.verifiedReports,
        confirmations: entry.confirmations,
      })),
    };
  }

  async deleteReport(userId: string, id: string) {
    const report = await this.reports.findOneBy({ id });
    if (!report) throw new NotFoundException('Report not found');
    if (report.reporterId !== userId)
      throw new ForbiddenException('You can only delete your own reports');
    await this.reports.update(id, { state: ReportState.REMOVED });
  }
}
