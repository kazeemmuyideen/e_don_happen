import { describe, expect, it, vi } from 'vitest';
import { deviceId } from './device.js';

const KEY = 'signal:device-id';
const PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

describe('deviceId', () => {
  it('returns an existing valid id and leaves it untouched', () => {
    localStorage.setItem(KEY, 'device-abc-123');

    expect(deviceId()).toBe('device-abc-123');
    expect(localStorage.getItem(KEY)).toBe('device-abc-123');
  });

  it('creates and persists a stable id on first use', () => {
    const first = deviceId();
    const second = deviceId();

    expect(first).toMatch(PATTERN);
    expect(second).toBe(first);
    expect(localStorage.getItem(KEY)).toBe(first);
  });

  it('replaces an invalid stored id with a valid one', () => {
    localStorage.setItem(KEY, 'short');

    const id = deviceId();

    expect(id).not.toBe('short');
    expect(id).toMatch(PATTERN);
    expect(localStorage.getItem(KEY)).toBe(id);
  });

  it('falls back to an empty string when storage reads fail', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage unavailable');
    });

    expect(deviceId()).toBe('');
  });

  it('falls back to an empty string when storage writes fail', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockReturnValue(null);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded');
    });

    expect(deviceId()).toBe('');
  });
});
