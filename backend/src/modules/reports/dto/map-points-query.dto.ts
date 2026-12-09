import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Matches,
  Min,
} from 'class-validator';
import { ReportCategory, ReportState } from '../interfaces/report.interface.js';

export class MapPointsQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(11)
  postcode?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{1,2}$/, { message: 'stateCode must be an INEC state code' })
  stateCode?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{1,2}-\d{1,2}$/, {
    message: 'lgaId must be an INEC LGA code such as 25-10',
  })
  lgaId?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{1,2}-\d{1,2}-\d{1,2}$/, {
    message: 'wardId must be an INEC ward code such as 25-10-04',
  })
  wardId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(100)
  @Max(100000)
  radius?: number;

  @IsOptional()
  @IsEnum(ReportCategory)
  category?: ReportCategory;

  @IsOptional()
  @IsEnum(ReportState)
  state?: ReportState;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2000)
  limit?: number;
}
