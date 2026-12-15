import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api.js';
import { AREAS, areaQuery } from '../data/areas.js';

const STATE_COLORS = {
  verified: '#15803d',
  corroborated: '#1d4ed8',
  disputed: '#b91c1c',
  resolved: '#0f766e',
  unverified: '#b45309',
};

const NIGERIA_BOUNDS = {
  minLatitude: 4.27,
  maxLatitude: 13.89,
  minLongitude: 2.67,
  maxLongitude: 14.68,
};

function MapError({ error, onRetry }) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
    >
      <span>{error.message || String(error)}</span>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-full border border-red-300 px-3 py-1.5 text-xs font-bold"
      >
        Retry
      </button>
    </div>
  );
}

export default function LiveMapPanel({ areas = [], locations = [], primary = null, radius = 5, category = '', onOpenReport }) {
  const [points, setPoints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [focus, setFocus] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);
  const areaKey = locations.length
    ? locations.map((item) => item.lgaId).join('|')
    : areas.join('|');
  const primaryPoint =
    primary &&
    Number.isFinite(Number(primary.latitude)) &&
    Number.isFinite(Number(primary.longitude))
      ? {
          name: primary.area || primary.display || 'Postcode',
          latitude: Number(primary.latitude),
          longitude: Number(primary.longitude),
        }
      : null;
  const primaryKey = primaryPoint ? `${primaryPoint.latitude},${primaryPoint.longitude}` : '';

  const load = useCallback(async () => {
    const controller = new AbortController();
    setLoading(true);
    try {
      const queries = primaryPoint
        ? [
            new URLSearchParams({
              latitude: String(primaryPoint.latitude),
              longitude: String(primaryPoint.longitude),
              radius: String(radius * 1000),
              limit: '2000',
              ...(primary.postcode ? { postcode: primary.postcode } : {}),
              ...(category ? { category } : {}),
            }),
          ]
        : locations.length
          ? locations.map((item) => {
              const query = new URLSearchParams({
                latitude: String(Number(item.latitude)),
                longitude: String(Number(item.longitude)),
                radius: String(radius * 1000),
                limit: '2000',
                stateCode: item.stateCode,
                lgaId: item.lgaId,
                ...(category ? { category } : {}),
              });
              return query;
            })
          : areaKey
            ? areaKey
                .split('|')
                .filter(Boolean)
                .map((name) => {
                  const query = areaQuery(name, radius, category);
                  query.set('limit', '2000');
                  return query;
                })
            : [
                new URLSearchParams({
                  limit: '2000',
                  ...(category ? { category } : {}),
                }),
              ];
      const batches = await Promise.all(
        queries.map(async (query) =>
          api(`/reports/map-points?${query}`, {
            signal: controller.signal,
          }),
        ),
      );
      const merged = new Map();
      for (const batch of batches) {
        for (const point of Array.isArray(batch) ? batch : []) {
          if (!merged.has(point.id)) merged.set(point.id, point);
        }
      }
      setPoints([...merged.values()]);
      setError(null);
      setFocus(null);
      setUpdatedAt(new Date());
    } catch (err) {
      if (err?.name !== 'AbortError') setError(err);
    } finally {
      setLoading(false);
    }
  }, [areaKey, category, locations, primary, primaryKey, radius]);

  useEffect(() => {
    void load();
    return undefined;
  }, [load]);

  const bounds = useMemo(() => {
    const nationalCenters = locations
      .filter(
        (item) =>
          Number.isFinite(Number(item.latitude)) &&
          Number.isFinite(Number(item.longitude)),
      )
      .map((item) => ({
        name: item.lgaName,
        latitude: Number(item.latitude),
        longitude: Number(item.longitude),
      }));
    const fallbackCenters = areaKey
      .split('|')
      .filter((name) => AREAS[name])
      .map((name) => ({ name, ...AREAS[name] }));
    const centers = primaryPoint
      ? [primaryPoint]
      : nationalCenters.length
        ? nationalCenters
        : fallbackCenters;
    if (!centers.length) {
      return {
        ...NIGERIA_BOUNDS,
        latitudeSpan:
          NIGERIA_BOUNDS.maxLatitude - NIGERIA_BOUNDS.minLatitude,
        longitudeSpan:
          NIGERIA_BOUNDS.maxLongitude - NIGERIA_BOUNDS.minLongitude,
      };
    }
    const latDelta = radius / 111 + 0.02;
    const avgLat = centers.reduce((sum, point) => sum + point.latitude, 0) / centers.length;
    const lonDelta = radius / (111 * Math.max(0.2, Math.cos((avgLat * Math.PI) / 180))) + 0.02;
    const minLatitude = Math.min(...centers.map((p) => p.latitude)) - latDelta;
    const maxLatitude = Math.max(...centers.map((p) => p.latitude)) + latDelta;
    const minLongitude = Math.min(...centers.map((p) => p.longitude)) - lonDelta;
    const maxLongitude = Math.max(...centers.map((p) => p.longitude)) + lonDelta;
    return {
      minLatitude,
      maxLatitude,
      minLongitude,
      maxLongitude,
      latitudeSpan: Math.max(maxLatitude - minLatitude, 0.01),
      longitudeSpan: Math.max(maxLongitude - minLongitude, 0.01),
    };
  }, [areaKey, locations, primaryKey, radius]);

  const project = useCallback(
    (latitude, longitude) => ({
      x: ((longitude - bounds.minLongitude) / bounds.longitudeSpan) * 100,
      y: ((bounds.maxLatitude - latitude) / bounds.latitudeSpan) * 60,
    }),
    [bounds],
  );

  const clusters = useMemo(() => {
    const cells = new Map();
    for (const point of points) {
      const position = project(point.latitude, point.longitude);
      if (position.x < 0 || position.x > 100 || position.y < 0 || position.y > 60)
        continue;
      const key = `${Math.floor(position.x / 8)}:${Math.floor(position.y / 5)}`;
      const cluster = cells.get(key) || { x: 0, y: 0, count: 0, items: [] };
      cluster.x += position.x;
      cluster.y += position.y;
      cluster.count += 1;
      cluster.items.push(point);
      cells.set(key, cluster);
    }
    return [...cells.values()].map((cluster) => ({
      ...cluster,
      x: cluster.x / cluster.count,
      y: cluster.y / cluster.count,
      state: cluster.items[0]?.state || 'unverified',
    }));
  }, [points, project]);

  const visibleItems = focus?.items || points.slice(0, 8);
  const centerLabel = primaryPoint
    ? primaryPoint.name
    : locations.length
      ? locations.map((item) => item.lgaName).join(', ')
      : areas.length
        ? areas.join(', ')
        : 'Lagos';
  const hasAreaScope = Boolean(primaryPoint || locations.length || areas.length);

  return (
    <section className="rounded-3xl border border-ink/10 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Live map</h2>
          <p className="mt-1 text-sm text-ink-soft">
            {hasAreaScope
              ? `Approximate centres around ${centerLabel} within ${radius} km.`
              : 'Approximate public reports across Lagos and nearby areas.'}
          </p>
        </div>
        <button
          type="button"
          className="btn-outline"
          disabled={loading}
          onClick={() => void load()}
        >
          {loading ? 'Updating…' : 'Refresh map'}
        </button>
      </div>
      <MapError error={error} onRetry={() => void load()} />
      {loading && !points.length ? (
        <div
          role="status"
          aria-label="Loading the live map"
          className="mt-5 h-64 animate-pulse rounded-2xl bg-ink/5"
        />
      ) : (
        <>
          <svg
            viewBox="0 0 100 60"
            className="mt-5 w-full rounded-2xl border border-ink/10 bg-primary-soft"
            role="img"
            aria-label={`Approximate map with ${points.length} reports`}
          >
            {[20, 40].map((y) => (
              <line key={`y-${y}`} x1="0" y1={y} x2="100" y2={y} stroke="#d8ded8" strokeWidth="0.2" />
            ))}
            {[25, 50, 75].map((x) => (
              <line key={`x-${x}`} x1={x} y1="0" x2={x} y2="60" stroke="#d8ded8" strokeWidth="0.2" />
            ))}
            {primaryPoint && (
              <g>
                <circle
                  cx={project(primaryPoint.latitude, primaryPoint.longitude).x}
                  cy={project(primaryPoint.latitude, primaryPoint.longitude).y}
                  r="1.4"
                  fill="none"
                  stroke="#1f3d2b"
                  strokeWidth="0.4"
                />
                <text
                  x={project(primaryPoint.latitude, primaryPoint.longitude).x + 1.8}
                  y={project(primaryPoint.latitude, primaryPoint.longitude).y + 1.2}
                  fill="#1f3d2b"
                  fontSize="2.6"
                >
                  {primaryPoint.name}
                </text>
              </g>
            )}
            {!primaryPoint &&
              (locations.length
                ? locations
                    .filter(
                      (item) =>
                        Number.isFinite(Number(item.latitude)) &&
                        Number.isFinite(Number(item.longitude)),
                    )
                    .map((item) => ({
                      name: item.lgaName,
                      latitude: Number(item.latitude),
                      longitude: Number(item.longitude),
                    }))
                : areaKey
                    .split('|')
                    .filter((name) => AREAS[name])
                    .map((name) => ({ name, ...AREAS[name] }))
              ).map((center, index) => {
                const position = project(center.latitude, center.longitude);
                return (
                  <g key={`${center.name}-${index}`}>
                    <circle
                      cx={position.x}
                      cy={position.y}
                      r="1.4"
                      fill="none"
                      stroke="#1f3d2b"
                      strokeWidth="0.4"
                    />
                    <text
                      x={position.x + 1.8}
                      y={position.y + 1.2}
                      fill="#1f3d2b"
                      fontSize="2.6"
                    >
                      {center.name}
                    </text>
                  </g>
                );
              })}
            {clusters.map((cluster, index) => (
              <g
                key={`${cluster.x}-${cluster.y}-${index}`}
                role="button"
                tabIndex={0}
                aria-label={`${cluster.count} report(s)`}
                onClick={() =>
                  cluster.items.length === 1
                    ? onOpenReport(cluster.items[0].id)
                    : setFocus(cluster)
                }
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return;
                  event.preventDefault();
                  if (cluster.items.length === 1) onOpenReport(cluster.items[0].id);
                  else setFocus(cluster);
                }}
                className="cursor-pointer"
              >
                <circle
                  cx={cluster.x}
                  cy={cluster.y}
                  r={2.2 + Math.min(cluster.count, 8) * 0.65}
                  fill={STATE_COLORS[cluster.state] || STATE_COLORS.unverified}
                  fillOpacity="0.72"
                  stroke="#ffffff"
                  strokeWidth="0.5"
                />
                {cluster.count > 1 && (
                  <text
                    x={cluster.x}
                    y={cluster.y + 0.9}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="2.8"
                    fontWeight="bold"
                  >
                    {cluster.count}
                  </text>
                )}
              </g>
            ))}
          </svg>
          <div className="mt-4 flex flex-wrap gap-3 text-[11px] text-ink-soft">
            {Object.entries(STATE_COLORS).map(([state, color]) => (
              <span key={state} className="flex items-center gap-1.5 capitalize">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: color }}
                />
                {state}
              </span>
            ))}
          </div>
          <div className="mt-5">
            <h3 className="text-sm font-bold">
              {focus ? 'Reports in selected cluster' : 'Most recent points'}
            </h3>
            {visibleItems.length ? (
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {visibleItems.map((point) => (
                  <li key={point.id}>
                    <button
                      type="button"
                      onClick={() => onOpenReport(point.id)}
                      className="w-full rounded-xl border border-ink/10 p-3 text-left text-xs hover:bg-primary-soft"
                    >
                      <span className="font-bold capitalize">{point.category}</span>
                      <span className="ml-2 capitalize text-ink-soft">{point.state}</span>
                      <span className="mt-1 block font-mono text-ink-soft">
                        {point.latitude}, {point.longitude}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-ink-soft">
                No public reports in this view yet.
              </p>
            )}
          </div>
          {updatedAt && (
            <p className="mt-4 text-[11px] text-ink-soft">
              Map updated {updatedAt.toLocaleTimeString('en-NG', { timeZone: 'Africa/Lagos' })}
            </p>
          )}
        </>
      )}
      <p className="mt-4 text-xs text-ink-soft">
        Public points are rounded to area centres. Exact coordinates and private
        details are never shown on this map.
      </p>
    </section>
  );
}
