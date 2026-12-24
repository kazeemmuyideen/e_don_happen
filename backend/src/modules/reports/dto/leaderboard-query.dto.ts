import { IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class LeaderboardQueryDto {
  @ApiPropertyOptional({ example: '24-15', description: 'INEC LGA code' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{1,2}-\d{1,2}$/, {
    message: 'lgaId must be an INEC LGA code such as 24-15',
  })
  lgaId?: string;

  @ApiPropertyOptional({ example: '24', description: 'INEC state code' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{1,2}$/, {
    message: 'stateCode must be an INEC state code',
  })
  stateCode?: string;

  @ApiPropertyOptional({ example: 7, description: 'Window in days (1-30)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  days?: number;

  @ApiPropertyOptional({ example: 10, description: 'Number of entries (1-25)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(25)
  limit?: number;
}
