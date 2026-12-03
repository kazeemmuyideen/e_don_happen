type MetricsState = {
  total: number;
  failures: number;
  byMethod: Record<string, number>;
  byStatus: Record<string, number>;
  byRoute: Record<string, number>;
  durations: number[];
};

const MAX_DURATIONS = 1000;
const MAX_ROUTES = 50;

const state: MetricsState = {
  total: 0,
  failures: 0,
  byMethod: {},
  byStatus: {},
  byRoute: {},
  durations: [],
};

export function normalizePath(req: any): string {
  const route = req?.route?.path;
  if (typeof route === 'string')
    return `${req.baseUrl || ''}${route}`.replace(/\/+/g, '/');
  return String(req?.path || 'unmatched')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id')
    .replace(/\d+/g, ':id');
}

function increment(bucket: Record<string, number>, key: string) {
  bucket[key] = (bucket[key] || 0) + 1;
}

export function requestMetrics(req: any, res: any, next: () => void): void {
  const startedAt = Date.now();
  let recorded = false;
  const record = () => {
    if (recorded) return;
    recorded = true;
    const durationMs = Date.now() - startedAt;
    const status = String(res.statusCode || 500);
    const method = String(req.method || 'GET').toUpperCase();
    const route = normalizePath(req);

    state.total += 1;
    if (Number(status) >= 500) state.failures += 1;
    increment(state.byMethod, method);
    increment(state.byStatus, status);
    if (state.byRoute[route] || Object.keys(state.byRoute).length < MAX_ROUTES)
      increment(state.byRoute, route);
    state.durations.push(durationMs);
    if (state.durations.length > MAX_DURATIONS) state.durations.shift();
  };

  res.once('finish', record);
  res.once('close', record);
  next();
}

export function getMetricsSnapshot() {
  const durations = [...state.durations].sort((a, b) => a - b);
  const percentile = (fraction: number) => {
    if (!durations.length) return 0;
    const index = Math.min(
      durations.length - 1,
      Math.floor((durations.length - 1) * fraction),
    );
    return durations[index];
  };
  const totalDuration = durations.reduce((sum, value) => sum + value, 0);
  return {
    requests: {
      total: state.total,
      failures: state.failures,
      byMethod: { ...state.byMethod },
      byStatus: { ...state.byStatus },
      byRoute: { ...state.byRoute },
    },
    latencyMs: {
      average: durations.length
        ? Math.round(totalDuration / durations.length)
        : 0,
      p95: percentile(0.95),
      max: durations.length ? durations[durations.length - 1] : 0,
      sampleSize: durations.length,
    },
  };
}
