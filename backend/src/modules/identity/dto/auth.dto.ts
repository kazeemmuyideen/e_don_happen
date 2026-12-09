import {
  IsString,
  IsNotEmpty,
  IsOptional,
  MinLength,
  MaxLength,
  Matches,
  IsArray,
  ArrayMaxSize,
  IsBoolean,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UserRole } from '../interfaces/identity.interface.js';

export class SendOtpDto {
  @ApiProperty({ example: '+2348012345678' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\+?(?:0\d{10}|[1-9]\d{7,14})$/, {
    message: 'Invalid phone number format',
  })
  phone: string;
}

export class VerifyOtpDto {
  @ApiProperty({ example: '+2348012345678' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\+?(?:0\d{10}|[1-9]\d{7,14})$/, {
    message: 'Invalid phone number format',
  })
  phone: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{4,6}$/, { message: 'OTP must be 4 to 6 digits' })
  otp: string;
}

export class PrivacySettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  shareLocation?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showPhone?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showDisplayName?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowDirectMessages?: boolean;
}

export class CompleteProfileDto {
  @ApiProperty({ example: 'John Doe' })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(100)
  displayName: string;

  @ApiProperty({ example: 'en', required: false })
  @IsOptional()
  @IsString()
  language?: string;
}

export class NationalAreaDto {
  @ApiProperty({ example: '24' })
  @IsString()
  @Matches(/^\d{1,2}$/, { message: 'stateCode must be an INEC state code' })
  stateCode: string;

  @ApiProperty({ example: '24-11' })
  @IsString()
  @Matches(/^\d{1,2}-\d{1,2}$/, {
    message: 'lgaId must be an INEC LGA code such as 24-11',
  })
  lgaId: string;
}

export class UpdateProfileDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  lgas?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  @Type(() => NationalAreaDto)
  nationalAreas?: NationalAreaDto[];
  @ApiProperty({ example: 'John Doe', required: false })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  displayName?: string;

  @ApiProperty({ example: 'en', required: false })
  @IsOptional()
  @IsString()
  language?: string;

  @ApiPropertyOptional({ type: PrivacySettingsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PrivacySettingsDto)
  privacySettings?: PrivacySettingsDto;
}

export class UserTargetDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  userId: string;
}

export class AssignResponderDto extends UserTargetDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  communityId: string;
}

export class AssignCommunityAdminWithCommunityDto extends AssignResponderDto {}

export class UserAccountActionDto extends UserTargetDto {
  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class DeleteAccountDto {
  @ApiProperty({
    example: 'DELETE',
    description: 'Must be exactly DELETE to confirm account deletion',
  })
  @IsString()
  @IsNotEmpty()
  @Matches(/^DELETE$/, {
    message: 'confirmation must be exactly DELETE',
  })
  confirmation: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class LoginResponseDto {
  @ApiProperty()
  accessToken: string;

  @ApiProperty()
  user: {
    id: string;
    phone: string;
    displayName: string;
    role: UserRole;
    accountStatus: string;
    communityId?: string;
  };
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}

export class LogoutDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  refreshToken?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allSessions?: boolean;
}
