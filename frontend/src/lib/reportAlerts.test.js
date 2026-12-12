import { describe, expect, it } from 'vitest';
import { reportSubscription } from './reportAlerts.js';

const report = {
  category: 'traffic',
  areaName: 'Ikeja, Lagos',
  coordinates: { type: 'Point', coordinates: [3.3515, 6.6018] },
};

describe('reportSubscription', () => {
  it('builds a five kilometre subscription from report coordinates', () => {
    expect(reportSubscription(report)).toEqual({
      category: 'traffic',
      latitude: 6.6018,
      longitude: 3.3515,
      areaOrRadius: 5,
      priorityThreshold: 'normal',
      areas: [
        {
          name: 'Ikeja, Lagos',
          latitude: 6.6018,
          longitude: 3.3515,
          areaOrRadius: 5,
        },
      ],
    });
  });

  it('rejects reports without a category or usable point', () => {
    expect(() => reportSubscription({ coordinates: report.coordinates })).toThrow(
      'This report has no category to follow.',
    );
    expect(() => reportSubscription({ category: 'traffic' })).toThrow(
      'This report has no usable area for alerts.',
    );
  });
});
