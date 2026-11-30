import { decodeCursor, encodeCursor } from './report-cursor.js';

describe('report cursor', () => {
  it('round-trips a cursor', () => {
    const cursor = {
      submittedAt: '2026-11-30T01:00:00.000Z',
      id: 'report-1',
    };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
  });

  it('rejects malformed cursors', () => {
    expect(() => decodeCursor('not-a-cursor')).toThrow('Invalid cursor.');
  });

  it('rejects cursors with an invalid date', () => {
    const value = Buffer.from(
      JSON.stringify({ submittedAt: 'yesterday', id: 'report-1' }),
    ).toString('base64url');
    expect(() => decodeCursor(value)).toThrow('Invalid cursor.');
  });
});
