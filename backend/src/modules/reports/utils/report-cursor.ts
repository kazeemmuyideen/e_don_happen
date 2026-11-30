import { BadRequestException } from '@nestjs/common';

export interface ReportCursor {
  submittedAt: string;
  id: string;
}

export function encodeCursor(cursor: ReportCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

export function decodeCursor(value: string): ReportCursor {
  try {
    const parsed = JSON.parse(
      Buffer.from(value, 'base64url').toString('utf8'),
    ) as Partial<ReportCursor>;
    if (
      typeof parsed.submittedAt !== 'string' ||
      typeof parsed.id !== 'string' ||
      Number.isNaN(Date.parse(parsed.submittedAt))
    )
      throw new Error('Invalid shape');
    return { submittedAt: parsed.submittedAt, id: parsed.id };
  } catch {
    throw new BadRequestException('Invalid cursor.');
  }
}
