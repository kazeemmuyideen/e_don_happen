import { BadRequestException } from '@nestjs/common';
import { decodeInboxCursor, encodeInboxCursor } from './inbox-cursor.js';

describe('inbox cursor', () => {
  it('round-trips a cursor', () => {
    const cursor = {
      createdAt: '2026-01-01T10:00:00.000Z',
      id: '7f4c6f5a-0000-4000-8000-000000000001',
    };
    const encoded = encodeInboxCursor(cursor);
    expect(decodeInboxCursor(encoded)).toEqual(cursor);
  });

  it('rejects malformed cursors', () => {
    expect(() => decodeInboxCursor('not-base64-json')).toThrow(BadRequestException);
    expect(() =>
      decodeInboxCursor(Buffer.from('{"id":1}').toString('base64url')),
    ).toThrow(BadRequestException);
  });
});
