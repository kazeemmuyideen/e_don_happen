import { validateSync } from 'class-validator';
import {
  EVIDENCE_MAX_BASE64_LENGTH,
  UploadEvidenceDto,
} from './evidence.dto.js';

describe('UploadEvidenceDto', () => {
  const valid = (data: string) => {
    const dto = new UploadEvidenceDto();
    dto.fileName = 'photo.png';
    dto.mimeType = 'image/png';
    dto.data = data;
    return dto;
  };

  it('accepts base64 image data', () => {
    expect(validateSync(valid('iVBORw0KGgo=='))).toEqual([]);
  });

  it('rejects oversized encoded payloads', () => {
    const errors = validateSync(valid('A'.repeat(EVIDENCE_MAX_BASE64_LENGTH + 1)));
    expect(errors.some((error) => error.property === 'data')).toBe(true);
  });

  it('rejects non-base64 payloads', () => {
    const errors = validateSync(valid('not base64!'));
    expect(errors.some((error) => error.property === 'data')).toBe(true);
  });
});
