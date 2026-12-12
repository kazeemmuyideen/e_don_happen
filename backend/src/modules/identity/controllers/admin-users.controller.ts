import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../decorators/roles.decorator.js';
import { RolesGuard } from '../guards/roles.guard.js';
import { UserRole } from '../interfaces/identity.interface.js';
import { AdminUsersQueryDto } from '../dto/admin-users.dto.js';
import { AdminUsersService } from '../services/admin-users.service.js';

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin/users')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(UserRole.SUPER_ADMIN)
export class AdminUsersController {
  constructor(private readonly adminUsers: AdminUsersService) {}

  @Get()
  @ApiOperation({ summary: 'Search and list application users' })
  list(@Query() query: AdminUsersQueryDto) {
    return this.adminUsers.list(query);
  }

  @Get('summary')
  @ApiOperation({ summary: 'User totals by role and account status' })
  summary() {
    return this.adminUsers.summary();
  }

  @Get(':id')
  @ApiOperation({ summary: 'User profile and activity counts' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminUsers.findOne(id);
  }
}
