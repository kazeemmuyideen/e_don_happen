import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  ParseUUIDPipe,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { OptionalAuthGuard } from '../../../common/guards/optional-jwt-auth.guard.js';
import { FeedQueryDto } from '../dto/feed-query.dto.js';
import { LeaderboardQueryDto } from '../dto/leaderboard-query.dto.js';
import { MapPointsQueryDto } from '../dto/map-points-query.dto.js';
import { MyReportsQueryDto } from '../dto/my-reports-query.dto.js';
import { ReportsService } from '../services/reports.service.js';
import {
  CreateReportDto,
  UpdateReportDto,
  ConfirmationDto,
} from '../dto/create-report.dto.js';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Post()
  @UseGuards(AuthGuard('jwt'))
  async createReport(
    @Request() req: any,
    @Body() createReportDto: CreateReportDto,
  ) {
    return this.reportsService.createReport(req.user.id, createReportDto);
  }

  @Get()
  @UseGuards(OptionalAuthGuard)
  async getFeed(@Request() req: any, @Query() query: FeedQueryDto) {
    return this.reportsService.getFeed(query, req.user?.id);
  }

  @Get('map-points')
  async getMapPoints(@Query() query: MapPointsQueryDto) {
    return this.reportsService.getMapPoints(query);
  }

  @Get('mine')
  @UseGuards(AuthGuard('jwt'))
  async getMyReports(@Request() req: any, @Query() query: MyReportsQueryDto) {
    return this.reportsService.getMyReports(req.user.id, query);
  }

  @Get('leaderboard')
  async leaderboard(@Query() query: LeaderboardQueryDto) {
    return this.reportsService.leaderboard({
      lgaId: query.lgaId,
      stateCode: query.stateCode,
      days: query.days,
      limit: query.limit,
    });
  }

  @Get(':id')
  @UseGuards(OptionalAuthGuard)
  async getReport(@Request() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.reportsService.getReport(id, req.user?.id);
  }

  @Put(':id')
  @UseGuards(AuthGuard('jwt'))
  async updateReport(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateReportDto: UpdateReportDto,
  ) {
    return this.reportsService.updateReport(req.user.id, id, updateReportDto);
  }

  @Post('confirm')
  @UseGuards(AuthGuard('jwt'))
  async addConfirmation(
    @Request() req: any,
    @Body() confirmationDto: ConfirmationDto,
  ) {
    return this.reportsService.addConfirmation(req.user.id, confirmationDto);
  }

  @Post(':id/recheck')
  @UseGuards(AuthGuard('jwt'))
  async recheckReport(@Request() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.reportsService.recheckReport(req.user.id, id);
  }

  @Delete(':id')
  @UseGuards(AuthGuard('jwt'))
  async deleteReport(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.reportsService.deleteReport(req.user.id, id);
    return { message: 'Report deleted successfully' };
  }
}
