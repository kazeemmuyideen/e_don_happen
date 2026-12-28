import { describe, expect, it } from 'vitest';
import { FEED_WINDOWS, REPORT_STATES, sinceForWindow } from './feed.js';

describe('feed time window', () => {
  it('offers an all-time default plus 24h, 7d and 30d windows', () => {
    expect(FEED_WINDOWS.map((item) => item.value)).toEqual(['', '1', '7', '30']);
    expect(FEED_WINDOWS[0].label).toBe('Any time');
  });

  it('lists the public verification states plus all-states', () => {
    expect(REPORT_STATES.map((item) => item.value)).toEqual([
      '',
      'unverified',
      'corroborated',
      'verified',
      'disputed',
      'resolved',
    ]);
  });

  it('returns undefined for an empty or invalid window', () => {
    expect(sinceForWindow('')).toBeUndefined();
    expect(sinceForWindow(undefined)).toBeUndefined();
    expect(sinceForWindow('0')).toBeUndefined();
    expect(sinceForWindow('nope')).toBeUndefined();
  });

  it('subtracts the chosen number of days from now', () => {
    const now = Date.UTC(2026, 0, 10, 12, 0, 0);
    expect(sinceForWindow('1', now)).toBe('2026-01-09T12:00:00.000Z');
    expect(sinceForWindow('7', now)).toBe('2026-01-03T12:00:00.000Z');
    expect(sinceForWindow('30', now)).toBe('2025-12-11T12:00:00.000Z');
  });

  it('caps very large windows at 365 days', () => {
    const now = Date.UTC(2026, 0, 10, 12, 0, 0);
    expect(sinceForWindow('99999', now)).toBe(
      new Date(now - 365 * 86_400_000).toISOString(),
    );
  });
});
