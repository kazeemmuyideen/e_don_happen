import { Report } from '../../reports/entities/report.entity.js';
import { NotificationSubscription } from '../../notifications/entities/notification-subscription.entity.js';
import { Confirmation } from '../../incidents/entities/confirmation.entity.js';
import { SOSRequest } from '../../sos/entities/sos-request.entity.js';
import { Community } from '../../community/entities/community.entity.js';
import { AuditLog } from '../../analytics/entities/audit-log.entity.js';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../entities/user.entity.js';
import { UserRole, AccountStatus } from '../interfaces/identity.interface.js';
import { AdminUsersQueryDto } from '../dto/admin-users.dto.js';

@Injectable()
export class UserRepository {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async verifiedReportCount(userId: string) {
    return this.userRepository.manager.countBy(Report, {
      reporterId: userId,
      state: 'verified',
    });
  }

  async create(userData: Partial<User>): Promise<User> {
    const user = this.userRepository.create(userData);
    return this.userRepository.save(user);
  }

  async findById(id: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { id } });
  }

  async findByIdOrFail(id: string): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  async findByPhone(phone: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { phone } });
  }

  async findByRole(role: UserRole): Promise<User[]> {
    return this.userRepository.find({ where: { role } });
  }

  async findByCommunityId(communityId: string): Promise<User[]> {
    return this.userRepository.find({ where: { communityId } });
  }

  async findByRoleAndCommunity(
    role: UserRole,
    communityId: string,
  ): Promise<User[]> {
    return this.userRepository.find({ where: { role, communityId } });
  }

  async update(id: string, userData: Partial<User>): Promise<User> {
    await this.userRepository.update(id, userData);
    return this.findByIdOrFail(id);
  }

  async updateLastLogin(id: string): Promise<void> {
    await this.userRepository.update(id, { lastLoginAt: new Date() });
  }

  async findPendingVerification(): Promise<User[]> {
    return this.userRepository.find({
      where: { accountStatus: AccountStatus.PENDING_VERIFICATION },
    });
  }

  async findActiveByRole(role: UserRole): Promise<User[]> {
    return this.userRepository.find({
      where: { role, accountStatus: AccountStatus.ACTIVE },
    });
  }

  async countByRole(role: UserRole): Promise<number> {
    return this.userRepository.count({ where: { role } });
  }

  async findAdminPage(query: AdminUsersQueryDto) {
    const limit = query.limit ?? 25;
    const offset = query.offset ?? 0;
    const builder = this.userRepository.createQueryBuilder('user');

    if (query.search?.trim()) {
      const term = `%${query.search.trim().toLowerCase()}%`;
      builder.andWhere(
        '(LOWER(user.displayName) LIKE :term OR user.phone LIKE :term)',
        { term },
      );
    }
    if (query.role) builder.andWhere('user.role = :role', { role: query.role });
    if (query.status)
      builder.andWhere('user.accountStatus = :status', {
        status: query.status,
      });

    const [items, total] = await builder
      .orderBy('user.createdAt', 'DESC')
      .addOrderBy('user.id', 'DESC')
      .skip(offset)
      .take(limit)
      .getManyAndCount();

    return { items, total, limit, offset };
  }

  async adminSummary() {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const roleRows = await this.userRepository
      .createQueryBuilder('user')
      .select('user.role', 'key')
      .addSelect('COUNT(*)', 'count')
      .groupBy('user.role')
      .orderBy('count', 'DESC')
      .getRawMany<{ key: string; count: string }>();
    const statusRows = await this.userRepository
      .createQueryBuilder('user')
      .select('user.accountStatus', 'key')
      .addSelect('COUNT(*)', 'count')
      .groupBy('user.accountStatus')
      .orderBy('count', 'DESC')
      .getRawMany<{ key: string; count: string }>();
    const [total, newLast7Days, activeLast7Days] = await Promise.all([
      this.userRepository.count(),
      this.userRepository
        .createQueryBuilder('user')
        .where('user.createdAt >= :since', { since })
        .getCount(),
      this.userRepository
        .createQueryBuilder('user')
        .where('user.lastLoginAt >= :since', { since })
        .getCount(),
    ]);

    return {
      total,
      newLast7Days,
      activeLast7Days,
      byRole: roleRows.map((row) => ({
        key: row.key,
        count: Number(row.count),
      })),
      byStatus: statusRows.map((row) => ({
        key: row.key,
        count: Number(row.count),
      })),
    };
  }

  async adminDetailCounts(user: User) {
    const manager = this.userRepository.manager;
    const id = user.id;
    const [
      verifiedReports,
      totalReports,
      notificationSubscriptions,
      confirmations,
      sosRequests,
      community,
      auditRows,
      reportRows,
    ] = await Promise.all([
      manager.countBy(Report, { reporterId: id, state: 'verified' }),
      manager.countBy(Report, { reporterId: id }),
      manager.countBy(NotificationSubscription, { userId: id }),
      manager.countBy(Confirmation, { userId: id }),
      manager.countBy(SOSRequest, { requesterId: id }),
      user.communityId
        ? manager.findOne(Community, { where: { id: user.communityId } })
        : Promise.resolve(null),
      manager.find(AuditLog, {
        where: [{ targetId: id }, { actorId: id }],
        relations: { actor: true },
        order: { timestamp: 'DESC' },
        take: 10,
      }),
      manager.find(Report, {
        where: { reporterId: id },
        order: { submittedAt: 'DESC' },
        take: 5,
      }),
    ]);

    return {
      verifiedReports,
      totalReports,
      notificationSubscriptions,
      confirmations,
      sosRequests,
      community: community
        ? {
            id: community.id,
            name: community.name,
            status: community.status,
            plan: community.plan,
          }
        : null,
      auditHistory: auditRows.map((row) => ({
        id: row.id,
        action: row.action,
        actorId: row.actorId,
        actorName: row.actor?.displayName || null,
        targetId: row.targetId,
        reason: row.reason,
        timestamp: row.timestamp,
      })),
      recentReports: reportRows.map((report) => ({
        id: report.id,
        category: report.category,
        state: report.state,
        submittedAt: report.submittedAt,
        stateCode: report.stateCode,
        lgaId: report.lgaId,
        wardId: report.wardId,
        areaName: report.metadata?.areaName || null,
        description: report.description?.slice(0, 160) || '',
      })),
    };
  }

  async findWithRelations(id: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { id },
      relations: {
        locationPreference: true,
        responderProfiles: { community: true },
      },
    });
  }
}
