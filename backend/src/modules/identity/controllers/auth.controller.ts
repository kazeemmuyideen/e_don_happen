import {
  Controller,
  Post,
  Get,
  Put,
  Delete,
  Body,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiResponse,
} from '@nestjs/swagger';
import { AuthService } from '../services/auth.service.js';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../guards/roles.guard.js';
import { Roles } from '../decorators/roles.decorator.js';
import {
  SendOtpDto,
  VerifyOtpDto,
  CompleteProfileDto,
  UpdateProfileDto,
  RefreshTokenDto,
  LogoutDto,
  LoginResponseDto,
  AssignResponderDto,
  AssignCommunityAdminWithCommunityDto,
  UserAccountActionDto,
  UserTargetDto,
  DeleteAccountDto,
} from '../dto/auth.dto.js';
import { UserRole } from '../interfaces/identity.interface.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('send-otp')
  @ApiOperation({ summary: 'Send OTP to phone number' })
  @ApiResponse({ status: 200, description: 'OTP sent successfully' })
  @HttpCode(HttpStatus.OK)
  async sendOtp(@Body() sendOtpDto: SendOtpDto) {
    return this.authService.sendOtp(sendOtpDto);
  }

  @Post('verify-otp')
  @ApiOperation({ summary: 'Verify OTP and login/register' })
  @ApiResponse({
    status: 200,
    description: 'Login successful',
    type: LoginResponseDto,
  })
  @HttpCode(HttpStatus.OK)
  async verifyOtp(@Body() verifyOtpDto: VerifyOtpDto) {
    return this.authService.verifyOtpAndLogin(verifyOtpDto);
  }

  @Post('refresh')
  @ApiOperation({ summary: 'Refresh access token' })
  @ApiResponse({ status: 200, description: 'Token refreshed' })
  @HttpCode(HttpStatus.OK)
  async refreshToken(@Body() refreshTokenDto: RefreshTokenDto) {
    return this.authService.refreshToken(refreshTokenDto);
  }

  @Post('logout')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke refresh sessions for the current user' })
  @ApiResponse({ status: 200, description: 'Logged out' })
  @HttpCode(HttpStatus.OK)
  async logout(@Request() req: any, @Body() dto: LogoutDto) {
    return this.authService.logout(req.user.id, dto);
  }

  @Get('profile')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current user profile' })
  @ApiResponse({ status: 200, description: 'User profile' })
  async getProfile(@Request() req: any) {
    return this.authService.getProfile(req.user.id);
  }

  @Put('profile')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update user profile' })
  @ApiResponse({ status: 200, description: 'Profile updated' })
  async updateProfile(
    @Request() req: any,
    @Body() updateProfileDto: UpdateProfileDto,
  ) {
    return this.authService.updateProfile(req.user.id, updateProfileDto);
  }

  @Put('complete-profile')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Complete profile after first login' })
  @ApiResponse({ status: 200, description: 'Profile completed' })
  async completeProfile(
    @Request() req: any,
    @Body() completeProfileDto: CompleteProfileDto,
  ) {
    return this.authService.completeProfile(req.user.id, completeProfileDto);
  }

  @Post('assign-responder')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.SUPER_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Assign responder role to user (admin only)' })
  @ApiResponse({ status: 200, description: 'Role assigned' })
  async assignResponder(
    @Request() req: any,
    @Body() body: AssignResponderDto,
  ) {
    return this.authService.assignResponderRole(
      req.user.id,
      body.userId,
      body.communityId,
    );
  }

  @Post('assign-moderator')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.SUPER_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Assign moderator role (super admin only)' })
  @ApiResponse({ status: 200, description: 'Role assigned' })
  async assignModerator(
    @Request() req: any,
    @Body() body: UserTargetDto,
  ) {
    return this.authService.assignModeratorRole(req.user.id, body.userId);
  }

  @Post('assign-community-admin')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.SUPER_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Assign community admin role (super admin only)' })
  @ApiResponse({ status: 200, description: 'Role assigned' })
  async assignCommunityAdmin(
    @Request() req: any,
    @Body() body: AssignCommunityAdminWithCommunityDto,
  ) {
    return this.authService.assignCommunityAdminRole(
      req.user.id,
      body.userId,
      body.communityId,
    );
  }

  @Post('suspend')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.MODERATOR, UserRole.SUPER_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Suspend user (moderator+)' })
  @ApiResponse({ status: 200, description: 'User suspended' })
  async suspendUser(
    @Request() req: any,
    @Body() body: UserAccountActionDto,
  ) {
    return this.authService.suspendUser(
      req.user.id,
      body.userId,
      body.reason,
    );
  }

  @Post('ban')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.MODERATOR, UserRole.SUPER_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Ban user (moderator+)' })
  @ApiResponse({ status: 200, description: 'User banned' })
  async banUser(
    @Request() req: any,
    @Body() body: UserAccountActionDto,
  ) {
    return this.authService.banUser(
      req.user.id,
      body.userId,
      body.reason,
    );
  }

  @Post('reactivate')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.MODERATOR, UserRole.SUPER_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Reactivate suspended/banned user (moderator+)' })
  @ApiResponse({ status: 200, description: 'User reactivated' })
  async reactivateUser(
    @Request() req: any,
    @Body() body: UserTargetDto,
  ) {
    return this.authService.reactivateUser(req.user.id, body.userId);
  }

  @Post('deactivate')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Deactivate own account' })
  @ApiResponse({ status: 200, description: 'Account deactivated' })
  async deactivateSelf(@Request() req: any) {
    return this.authService.deactivateUser(req.user.id);
  }

  @Get('account/export')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Export the current user account data' })
  @ApiResponse({ status: 200, description: 'Account data export' })
  async exportAccount(
    @Request() req: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    const exported = await this.authService.exportAccount(req.user.id);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="signal-account-export-${req.user.id}.json"`,
    );
    return exported;
  }

  @Delete('account')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Permanently delete own account' })
  @ApiResponse({ status: 200, description: 'Account deleted' })
  @HttpCode(HttpStatus.OK)
  async deleteAccount(
    @Request() req: any,
    @Body() dto: DeleteAccountDto,
  ) {
    return this.authService.deleteAccount(req.user.id, dto);
  }
}
