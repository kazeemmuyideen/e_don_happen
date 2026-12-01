import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export const EVIDENCE_MAX_BYTES = 5 * 1024 * 1024;
export const EVIDENCE_MAX_BASE64_LENGTH = Math.ceil(
  (EVIDENCE_MAX_BYTES * 4) / 3,
);

export const EVIDENCE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const EVIDENCE_MODERATION_STATES = [
  'pending',
  'approved',
  'rejected',
] as const;

export class UploadEvidenceDto {
  @ApiProperty({ example: 'flood.jpg', maxLength: 255 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName: string;

  @ApiProperty({ enum: EVIDENCE_MIME_TYPES })
  @IsIn(EVIDENCE_MIME_TYPES)
  mimeType: string;

  @ApiProperty({ description: 'Base64-encoded file contents' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(EVIDENCE_MAX_BASE64_LENGTH)
  @Matches(/^(?:data:[^;,]+;base64,)?[A-Za-z0-9+/]*={0,2}$/, {
    message: 'Evidence data must be base64',
  })
  data: string;
}

export class ModerateEvidenceDto {
  @ApiProperty({ enum: EVIDENCE_MODERATION_STATES })
  @IsIn(EVIDENCE_MODERATION_STATES)
  moderationState: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
