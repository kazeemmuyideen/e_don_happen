import { Injectable } from '@nestjs/common';
import { UserRepository } from '../repositories/user.repository.js';
import { AdminUsersQueryDto } from '../dto/admin-users.dto.js';
import { User } from '../entities/user.entity.js';

function summary(user: User) {
  return {
    id: user.id,
    phone: user.phone,
    displayName: user.displayName,
    role: user.role,
    accountStatus: user.accountStatus,
    communityId: user.communityId,
    language: user.language,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

function detail(
  user: User,
  counts: Awaited<ReturnType<UserRepository['adminDetailCounts']>>,
) {
  return {
    ...summary(user),
    updatedAt: user.updatedAt,
    nationalAreas: user.metadata?.nationalAreas || [],
    lgas: user.metadata?.lgas || [],
    verifiedReports: counts.verifiedReports,
    trustedContributor: counts.verifiedReports >= 10,
    totalReports: counts.totalReports,
    notificationSubscriptions: counts.notificationSubscriptions,
    confirmations: counts.confirmations,
    sosRequests: counts.sosRequests,
    community: counts.community,
  };
}

@Injectable()
export class AdminUsersService {
  constructor(private readonly users: UserRepository) {}

  async list(query: AdminUsersQueryDto) {
    const page = await this.users.findAdminPage(query);
    return {
      total: page.total,
      limit: page.limit,
      offset: page.offset,
      items: page.items.map(summary),
    };
  }

  summary() {
    return this.users.adminSummary();
  }

  async findOne(id: string) {
    const user = await this.users.findByIdOrFail(id);
    const counts = await this.users.adminDetailCounts(id);
    return detail(user, counts);
  }
}
