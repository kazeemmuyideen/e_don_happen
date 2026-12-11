import { afterEach, describe, expect, it, vi } from 'vitest';
import { reportShareText, reportUrl, shareReport } from './share.js';

const report = {
  id: 'abc 123',
  category: 'traffic',
  areaName: 'Ikeja, Lagos',
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('share helpers', () => {
  it('builds a dashboard report link', () => {
    expect(reportUrl('abc 123')).toBe('http://localhost:3000/dashboard?report=abc%20123');
  });

  it('describes the report without private details', () => {
    expect(reportShareText(report)).toBe(
      'Traffic report around Ikeja, Lagos. Check it on E don happen.',
    );
  });

  it('uses the native share sheet when available', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { share });
    await expect(shareReport(report)).resolves.toBe('shared');
    expect(share).toHaveBeenCalledWith({
      title: 'E don happen report',
      text: 'Traffic report around Ikeja, Lagos. Check it on E don happen.',
      url: 'http://localhost:3000/dashboard?report=abc%20123',
    });
  });

  it('falls back to copying the report link', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await expect(shareReport(report)).resolves.toBe('copied');
    expect(writeText).toHaveBeenCalledWith(
      'http://localhost:3000/dashboard?report=abc%20123',
    );
  });

  it('does not copy when the user cancels sharing', async () => {
    const share = vi.fn().mockRejectedValue(new Error('cancelled'));
    share.mockRejectedValue(
      Object.assign(new Error('cancelled'), { name: 'AbortError' }),
    );
    vi.stubGlobal('navigator', { share });
    await expect(shareReport(report)).resolves.toBe('cancelled');
  });

  it('reports unsupported devices', async () => {
    vi.stubGlobal('navigator', {});
    await expect(shareReport(report)).rejects.toThrow(
      'Sharing is not supported on this device.',
    );
  });
});
