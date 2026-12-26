import { describe, expect, it, vi, afterEach } from 'vitest';
import { QUICK_ACTIONS, confirmQuickAction } from './moderation.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('moderation quick actions', () => {
  it('maps each kind to its quick endpoint and a valid reason', () => {
    for (const [kind, config] of Object.entries(QUICK_ACTIONS)) {
      expect(config.endpoint('abc')).toBe(`/moderation/reports/abc/${kind}`);
      expect(config.reason.length).toBeGreaterThanOrEqual(10);
      expect(config.success.length).toBeGreaterThan(0);
    }
  });

  it('uses the flag endpoint name for flag', () => {
    expect(QUICK_ACTIONS.flag.endpoint('x')).toBe('/moderation/reports/x/flag');
  });

  it('asks for confirmation with the reason', () => {
    const confirm = vi.fn(() => true);
    vi.stubGlobal('confirm', confirm);
    expect(confirmQuickAction('approve', 'some reason text')).toBe(true);
    expect(confirm).toHaveBeenCalledWith(
      expect.stringContaining('some reason text'),
    );
  });
});
