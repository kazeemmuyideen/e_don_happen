import { describe, expect, it } from 'vitest';
import { formatTimestamp } from './format.js';

describe('formatTimestamp', () => {
  it('returns a dash for missing or invalid values', () => {
    expect(formatTimestamp('')).toBe('—');
    expect(formatTimestamp(null)).toBe('—');
    expect(formatTimestamp(undefined)).toBe('—');
    expect(formatTimestamp('not-a-date')).toBe('—');
  });

  it('formats valid timestamps in West Africa Time', () => {
    expect(formatTimestamp('2024-01-15T12:00:00Z')).toBe(
      '15 Jan 2024, 13:00',
    );
  });

  it('handles Date objects', () => {
    expect(formatTimestamp(new Date('2024-06-01T08:30:00Z'))).toBe(
      '1 Jun 2024, 09:30',
    );
  });
});
