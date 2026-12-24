import { Type } from 'class-transformer';
import {
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ClientErrorEventDto {
  @ApiProperty({ example: 'Cannot read properties of undefined' })
  @IsString()
  @MaxLength(500)
  message: string;

  @ApiPropertyOptional({ example: 'https://app.example.com/dashboard' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  url?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  stack?: string;
}

export class ClientErrorDto {
  @ApiPropertyOptional({ example: "Cannot read properties of undefined" })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  message?: string;

  @ApiPropertyOptional({ example: 'https://app.example.com/dashboard' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  url?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  stack?: string;

  @ApiPropertyOptional({ type: [ClientErrorEventDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ClientErrorEventDto)
  events?: ClientErrorEventDto[];
}
