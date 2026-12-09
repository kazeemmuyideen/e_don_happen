import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Report } from '../entities/report.entity.js';
import type {
  FeedQueryParams,
  MapPointsQueryParams,
  MyReportsQueryParams,
} from '../interfaces/report.interface.js';
import {
  PUBLIC_REPORT_STATES,
  ReportCategory,
  ReportState,
} from '../interfaces/report.interface.js';

@Injectable()
export class ReportsRepository {
  constructor(
    @InjectRepository(Report)
    private readonly reportRepository: Repository<Report>,
  ) {}

  async create(report: Partial<Report>): Promise<Report> {
    const newReport = this.reportRepository.create(report);
    return this.reportRepository.save(newReport);
  }

  async findById(id: string): Promise<Report | null> {
    return this.reportRepository.findOne({
      where: { id },
      relations: { reporter: true },
      select: { reporter: { id: true, displayName: true } },
    });
  }

  async findForFeed(
    params: FeedQueryParams,
    cursor?: { submittedAt: string; id: string },
  ): Promise<{ reports: Report[]; hasMore: boolean }> {
    const query = this.reportRepository
      .createQueryBuilder('report')
      .leftJoin('report.reporter', 'reporter')
      .addSelect(['reporter.id', 'reporter.displayName'])
      .where('report.state IN (:...states)', {
        states: PUBLIC_REPORT_STATES,
      });

    if (params.postcode) {
      const prefix = params.postcode.replace(/[\s-]/g, '').toUpperCase();
      query.andWhere("report.metadata->>'postcode' LIKE :postcode", {
        postcode: `${prefix}%`,
      });
    }

    if (params.stateCode) {
      query.andWhere('report.state_code = :stateCode', {
        stateCode: params.stateCode,
      });
    }

    if (params.lgaId) {
      query.andWhere('report.lga_id = :lgaId', { lgaId: params.lgaId });
    }

    if (params.wardId) {
      query.andWhere('report.ward_id = :wardId', { wardId: params.wardId });
    }

    if (
      params.latitude !== undefined &&
      params.longitude !== undefined &&
      params.radius !== undefined
    ) {
      query.andWhere(
        `ST_DWithin(report.coordinates_or_area::geography, ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography, :radius)`,
        { lat: params.latitude, lon: params.longitude, radius: params.radius },
      );
    }

    if (params.category) {
      query.andWhere('report.category = :category', {
        category: params.category,
      });
    }

    if (params.state) {
      query.andWhere('report.state = :state', { state: params.state });
    }

    if (params.since) {
      query.andWhere('report.submitted_at > :since', {
        since: new Date(params.since),
      });
    }

    if (cursor) {
      query.andWhere(
        '(report.submitted_at, report.id) < (:cursorAt, :cursorId)',
        {
          cursorAt: new Date(cursor.submittedAt),
          cursorId: cursor.id,
        },
      );
    }

    query
      .orderBy('report.submittedAt', 'DESC')
      .addOrderBy('report.id', 'DESC')
      .take((params.limit || 20) + 1);
    if (!cursor) query.skip(params.offset || 0);

    const reports = await query.getMany();
    return {
      reports: reports.slice(0, params.limit || 20),
      hasMore: reports.length > (params.limit || 20),
    };
  }

  async findForReporter(
    reporterId: string,
    params: MyReportsQueryParams,
    cursor?: { submittedAt: string; id: string },
  ): Promise<{ reports: Report[]; hasMore: boolean }> {
    const limit = params.limit || 20;
    const query = this.reportRepository
      .createQueryBuilder('report')
      .leftJoin('report.reporter', 'reporter')
      .addSelect(['reporter.id', 'reporter.displayName'])
      .where('report.reporterId = :reporterId', { reporterId });

    if (params.category) {
      query.andWhere('report.category = :category', {
        category: params.category,
      });
    }

    if (params.state) {
      query.andWhere('report.state = :state', { state: params.state });
    }

    if (cursor) {
      query.andWhere(
        '(report.submitted_at, report.id) < (:cursorAt, :cursorId)',
        {
          cursorAt: new Date(cursor.submittedAt),
          cursorId: cursor.id,
        },
      );
    }

    query
      .orderBy('report.submittedAt', 'DESC')
      .addOrderBy('report.id', 'DESC')
      .take(limit + 1);

    const reports = await query.getMany();
    return {
      reports: reports.slice(0, limit),
      hasMore: reports.length > limit,
    };
  }

  async findMapPoints(params: MapPointsQueryParams): Promise<
    Array<{
      id: string;
      category: string;
      state: string;
      stateCode: string | null;
      lgaId: string | null;
      lat: number;
      lng: number;
    }>
  > {
    const query = this.reportRepository
      .createQueryBuilder('report')
      .select('report.id', 'id')
      .addSelect('report.category', 'category')
      .addSelect('report.state', 'state')
      .addSelect('report.state_code', 'stateCode')
      .addSelect('report.lga_id', 'lgaId')
      .addSelect('ST_X(report.coordinates_or_area)', 'lng')
      .addSelect('ST_Y(report.coordinates_or_area)', 'lat')
      .where('report.state IN (:...states)', {
        states: PUBLIC_REPORT_STATES,
      });

    if (params.postcode) {
      const prefix = params.postcode.replace(/[\s-]/g, '').toUpperCase();
      query.andWhere("report.metadata->>'postcode' LIKE :postcode", {
        postcode: `${prefix}%`,
      });
    }

    if (params.stateCode) {
      query.andWhere('report.state_code = :stateCode', {
        stateCode: params.stateCode,
      });
    }

    if (params.lgaId) {
      query.andWhere('report.lga_id = :lgaId', { lgaId: params.lgaId });
    }

    if (params.wardId) {
      query.andWhere('report.ward_id = :wardId', { wardId: params.wardId });
    }

    if (
      params.latitude !== undefined &&
      params.longitude !== undefined &&
      params.radius !== undefined
    ) {
      query.andWhere(
        `ST_DWithin(report.coordinates_or_area::geography, ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography, :radius)`,
        { lat: params.latitude, lon: params.longitude, radius: params.radius },
      );
    }

    if (params.category) {
      query.andWhere('report.category = :category', {
        category: params.category,
      });
    }

    if (params.state) {
      query.andWhere('report.state = :state', { state: params.state });
    }

    query.orderBy('report.submittedAt', 'DESC').take(params.limit || 1000);
    return query.getRawMany();
  }

  async countVerifiedByReporterIds(
    reporterIds: string[],
  ): Promise<Map<string, number>> {
    if (reporterIds.length === 0) return new Map();
    const rows = await this.reportRepository
      .createQueryBuilder('report')
      .select('report.reporterId', 'reporterId')
      .addSelect('COUNT(*)', 'count')
      .where('report.reporterId IN (:...reporterIds)', { reporterIds })
      .andWhere('report.state = :state', { state: ReportState.VERIFIED })
      .groupBy('report.reporterId')
      .getRawMany<{ reporterId: string; count: string }>();
    return new Map(rows.map((row) => [row.reporterId, Number(row.count)]));
  }

  async updateState(id: string, state: ReportState): Promise<void> {
    await this.reportRepository.update(id, { state });
  }

  async findDuplicates(
    category: ReportCategory,
    latitude: number,
    longitude: number,
    radiusKm: number,
  ): Promise<Report[]> {
    return this.reportRepository
      .createQueryBuilder('report')
      .where('report.category = :category', { category })
      .andWhere(
        `ST_DWithin(report.coordinates_or_area::geography, ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography, :radius)`,
        { lat: latitude, lon: longitude, radius: radiusKm * 1000 },
      )
      .andWhere('report.state IN (:...states)', {
        states: [
          ReportState.UNVERIFIED,
          ReportState.CORROBORATED,
          ReportState.VERIFIED,
        ],
      })
      .orderBy('report.submittedAt', 'DESC')
      .take(10)
      .getMany();
  }

  async incrementConfirmations(id: string): Promise<void> {
    await this.reportRepository.increment({ id }, 'confirmationsCount', 1);
  }

  async incrementDisputes(id: string): Promise<void> {
    await this.reportRepository.increment({ id }, 'disputesCount', 1);
  }
}
