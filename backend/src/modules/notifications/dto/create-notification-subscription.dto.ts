import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
  Min,
  Max,
  IsIn,
  Matches,
  ArrayMaxSize,
  IsArray,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum NotificationPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export class QuietHoursDto {
  @ApiPropertyOptional({ example: '22:00' })
  @IsOptional()
  @IsString()
  @Matches(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/, {
    message: 'Quiet hours start must use HH:MM',
  })
  start?: string;

  @ApiPropertyOptional({ example: '07:00' })
  @IsOptional()
  @IsString()
  @Matches(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/, {
    message: 'Quiet hours end must use HH:MM',
  })
  end?: string;

  @ApiPropertyOptional({ example: ['Saturday', 'Sunday'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @IsIn(
    [
      'Sunday',
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
    ],
    { each: true },
  )
  days?: string[];
}

export class SubscriptionAreaDto {
  @ApiPropertyOptional({ example: 'Yaba' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @ApiProperty({ example: 6.5158 })
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude: number;

  @ApiProperty({ example: 3.3711 })
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude: number;

  @ApiProperty({ example: 5, description: 'Radius in kilometers' })
  @Type(() => Number)
  @IsNumber()
  @Min(0.1)
  @Max(100)
  areaOrRadius: number;
}

export class CreateNotificationSubscriptionDto {
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;
  @ApiProperty({
    enum: [
      'traffic',
      'flooding',
      'fire',
      'accident',
      'utility_outage',
      'security',
      'public_event',
      'community_disruption',
      'medical',
      'other',
    ],
  })
  @IsIn([
    'traffic',
    'weather',
    'fire',
    'security',
    'medical',
    'utilities',
    'community',
    'event',
    'other',
  ])
  category: string;

  @ApiProperty({ example: 3.5, description: 'Radius in kilometers' })
  @IsNumber()
  @Min(0.1)
  @Max(100)
  areaOrRadius: number;

  @ApiPropertyOptional({
    enum: NotificationPriority,
    default: NotificationPriority.NORMAL,
  })
  @IsOptional()
  @IsEnum(NotificationPriority)
  priorityThreshold?: NotificationPriority;

  @ApiPropertyOptional({ type: QuietHoursDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => QuietHoursDto)
  quietHours?: QuietHoursDto;

  @ApiPropertyOptional({ type: [SubscriptionAreaDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => SubscriptionAreaDto)
  areas?: SubscriptionAreaDto[];
}
