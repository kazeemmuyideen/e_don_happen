import { EventEmitter } from 'node:events';
import {
  getMetricsSnapshot,
  requestMetrics,
} from './request-metrics.middleware.js';

describe('requestMetrics', () => {
  it('records one completed request', () => {
    const before = getMetricsSnapshot().requests.total;
    const req = {
      method: 'GET',
      path: '/api/reports/123e4567-e89b-12d3-a456-426614174000',
      baseUrl: '/api',
      route: { path: '/reports/:id' },
    };
    const res: any = new EventEmitter();
    res.statusCode = 200;
    const next = vi.fn();

    requestMetrics(req, res, next);
    res.emit('finish');
    res.emit('close');

    expect(next).toHaveBeenCalledOnce();
    expect(getMetricsSnapshot().requests.total).toBe(before + 1);
    expect(getMetricsSnapshot().requests.byRoute['/api/reports/:id']).toBeGreaterThan(0);
  });

  it('counts server failures', () => {
    const before = getMetricsSnapshot().requests.failures;
    const req = { method: 'POST', path: '/api/reports', baseUrl: '/api' };
    const res: any = new EventEmitter();
    res.statusCode = 500;
    const next = vi.fn();

    requestMetrics(req, res, next);
    res.emit('finish');

    expect(getMetricsSnapshot().requests.failures).toBe(before + 1);
  });
});
