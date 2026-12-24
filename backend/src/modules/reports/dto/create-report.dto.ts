import {
  IsString,
  IsNotEmpty,
  IsUUID,
  IsOptional,
  IsEnum,
  ValidateNested,
  IsNumber,
  Min,
  Max,
  IsArray,
  ArrayMaxSize,
  IsBoolean,
  IsDefined,
  IsISO8601,
  MinLength,
  MaxLength,
  IsIn,
  Matches,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { ReportCategory } from '../interfaces/report.interface.js';

export class LocationDto {
  @ApiPropertyOptional({ example: 3.3711, description: 'Fallback or resolved longitude' })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional({ example: 6.5158, description: 'Fallback or resolved latitude' })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  radius?: number;

  @IsOptional()
  @IsString()
  areaName?: string;

  @ApiPropertyOptional({
    example: '25',
    description: 'INEC state code from the geography API',
  })
  @IsOptional()
  @IsString()
  @Matches(/^\d{1,2}$/, { message: 'stateCode must be an INEC state code' })
  stateCode?: string;

  @ApiPropertyOptional({
    example: '25-10',
    description: 'INEC LGA code from the geography API',
  })
  @IsOptional()
  @IsString()
  @Matches(/^\d{1,2}-\d{1,2}$/, {
    message: 'lgaId must be an INEC LGA code such as 25-10',
  })
  lgaId?: string;

  @ApiPropertyOptional({
    example: '25-10-04',
    description: 'INEC ward code from the geography API',
  })
  @IsOptional()
  @IsString()
  @Matches(/^\d{1,2}-\d{1,2}-\d{1,2}$/, {
    message: 'wardId must be an INEC ward code such as 25-10-04',
  })
  wardId?: string;

  @ApiPropertyOptional({
    example: 'EK-01-A03-FK-01',
    description:
      'NIPOST alphanumeric postcode (state, LGA, district, area, building). Separators and case are optional.',
  })
  @IsOptional()
  @IsString()
  @Matches(
    /^[A-Za-z]{2}[\s-]?\d{2}[\s-]?[A-Za-z0-9]{3}[\s-]?[A-Za-z]{2}[\s-]?\d{2}$/,
    {
      message:
        'Postcode must be a 5-segment NIPOST code such as EK-01-A03-FK-01',
    },
  )
  postcode?: string;
}

export class CreateReportDto {
  @IsEnum(ReportCategory)
  category: ReportCategory;

  @IsString()
  @IsNotEmpty()
  @MinLength(10)
  @MaxLength(1500)
  description: string;

  @IsDefined()
  @ValidateNested()
  @Type(() => LocationDto)
  location: LocationDto;

  @IsOptional()
  @IsISO8601()
  observedAt?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  evidenceReferences?: string[];

  @ApiPropertyOptional({
    example: false,
    description:
      'Hide the reporter identity from public feed and detail responses',
  })
  @IsOptional()
  @IsBoolean()
  anonymous?: boolean;
}

export class UpdateReportDto {
  @IsOptional()
  @IsEnum(ReportCategory)
  category?: ReportCategory;

  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(1500)
  description?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => LocationDto)
  location?: LocationDto;

  @IsOptional()
  @IsISO8601()
  observedAt?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  evidenceReferences?: string[];
}

export class ConfirmationDto {
  @IsUUID()
  reportId: string;

  @IsIn(['confirm', 'dispute'])
  action: 'confirm' | 'dispute';

  @IsOptional()
  @IsBoolean()
  firsthand?: boolean;
}
