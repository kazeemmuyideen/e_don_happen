import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../i18n/index.jsx';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { api } from '../lib/api.js';
import { AREAS, areaQuery } from '../data/areas.js';
import { ALL_HAZARDS, HAZARD_COLORS } from '../data/hazards.js';
import { reverseLookup } from '../lib/geography.js';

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
        className="rounded-full border border-red-300 px-3 py-1.5 text-xs font-bold"
        onClick={onRetry}
      >
        Retry
      </button>
    </div>
  );
}

export default function LiveMapPanel({
  areas = [],
  locations = [],
  primary = null,
  radius = 5,
  category = '',
  state = '',
  onOpenReport,
}) {
  const t = useT();
  const [points, setPoints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [focus, setFocus] = useState(null);
  const [reverse, setReverse] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [showHazards, setShowHazards] = useState(false);
  const mapNodeRef = useRef(null);
  const mapRef = useRef(null);
  const centersRef = useRef([]);
  const markerLayerRef = useRef(null);
  const hazardLayerRef = useRef(null);
  const radiusLayerRef = useRef(null);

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
  const primaryKey = primaryPoint
    ? `${primaryPoint.latitude},${primaryPoint.longitude}`
    : '';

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
      if (state) {
        for (const query of queries) query.set('state', state);
      }
      const batches = await Promise.all(
        queries.map(async (query) =>
          api(`/reports/map-points?${query}`, { signal: controller.signal }),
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
  }, [areaKey, category, locations, primary, primaryKey, radius, state]);

  useEffect(() => {
    void load();
    return undefined;
  }, [load]);

  const centers = useMemo(() => {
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
    if (primaryPoint) return [primaryPoint];
    if (nationalCenters.length) return nationalCenters;
    if (fallbackCenters.length) return fallbackCenters;
    return [
      {
        name: 'Lagos',
        latitude: (NIGERIA_BOUNDS.minLatitude + NIGERIA_BOUNDS.maxLatitude) / 2,
        longitude:
          (NIGERIA_BOUNDS.minLongitude + NIGERIA_BOUNDS.maxLongitude) / 2,
      },
    ];
  }, [areaKey, locations, primaryPoint]);

  useEffect(() => {
    if (mapRef.current || !mapNodeRef.current) return undefined;
    const map = L.map(mapNodeRef.current, {
      zoomControl: true,
      attributionControl: true,
      scrollWheelZoom: true,
      minZoom: 5,
      maxZoom: 17,
    });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    markerLayerRef.current = L.layerGroup().addTo(map);
    hazardLayerRef.current = L.layerGroup();
    radiusLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    const initial = centersRef.current[0];
    if (initial) map.setView([initial.latitude, initial.longitude], 11);
    let cancelled = false;
    map.on('click', (event) => {
      const lat = Number(event.latlng.lat.toFixed(6));
      const lng = Number(event.latlng.lng.toFixed(6));
      setReverse({ status: 'loading' });
      reverseLookup(lat, lng)
        .then((data) => {
          if (cancelled) return;
          setReverse(
            data?.lga ? { status: 'ok', lga: data.lga } : { status: 'none' },
          );
        })
        .catch(() => {
          if (!cancelled) setReverse({ status: 'error' });
        });
    });
    return () => {
      cancelled = true;
      map.remove();
      mapRef.current = null;
      markerLayerRef.current = null;
      hazardLayerRef.current = null;
      radiusLayerRef.current = null;
    };
  }, []);

  // Keep the view centred when the selected area changes.
  useEffect(() => {
    centersRef.current = centers;
    const map = mapRef.current;
    if (!map || !centers.length) return;
    const zoom = Number.isFinite(map.getZoom()) && map.getZoom() > 0 ? map.getZoom() : 11;
    map.setView([centers[0].latitude, centers[0].longitude], zoom);
  }, [centers]);

  // Render report markers.
  useEffect(() => {
    const layer = markerLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    for (const point of points) {
      const color = STATE_COLORS[point.state] || STATE_COLORS.unverified;
      const marker = L.circleMarker([point.latitude, point.longitude], {
        radius: 7,
        color: '#ffffff',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.85,
      });
      marker.bindTooltip(
        `${point.state} · ${point.category}`,
        { direction: 'top', offset: [0, -6] },
      );
      marker.on('click', () => {
        if (onOpenReport) onOpenReport(point.id);
      });
      layer.addLayer(marker);
    }
  }, [points, onOpenReport]);

  // Radius circle around the primary point.
  useEffect(() => {
    const layer = radiusLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (primaryPoint) {
      L.circle([primaryPoint.latitude, primaryPoint.longitude], {
        radius: radius * 1000,
        color: '#0b7a32',
        weight: 1.5,
        fillColor: '#19b84b',
        fillOpacity: 0.06,
        dashArray: '6 6',
      }).addTo(layer);
    }
  }, [primaryPoint, radius]);

  // Hazard overlay.
  useEffect(() => {
    const layer = hazardLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!showHazards) return;
    for (const hazard of ALL_HAZARDS) {
      const color = HAZARD_COLORS[hazard.severity] || HAZARD_COLORS.medium;
      const polygon = L.polygon(
        hazard.polygon.map(([lat, lng]) => [lat, lng]),
        {
          color,
          weight: 1.5,
          fillColor: color,
          fillOpacity: 0.18,
        },
      );
      polygon.bindTooltip(`${hazard.name} (${hazard.severity} risk)`, {
        sticky: true,
      });
      polygon.addTo(layer);
    }
  }, [showHazards]);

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
        <div className="flex items-center gap-2">
          <button
            type="button"
            className={showHazards ? 'btn-primary' : 'btn-outline'}
            aria-pressed={showHazards}
            onClick={() => setShowHazards((value) => !value)}
          >
            {showHazards ? t('map.hazardsOn') : t('map.hazards')}
          </button>
          <button
            type="button"
            className="btn-outline"
            disabled={loading}
            onClick={() => void load()}
          >
            {loading ? 'Updating…' : t('map.refresh')}
          </button>
        </div>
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
          <div
            ref={mapNodeRef}
            aria-label="Interactive map of community reports"
            className="mt-5 h-80 w-full rounded-2xl border border-ink/10 bg-primary-soft sm:h-96"
          />
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-ink-soft">
            {Object.entries(STATE_COLORS).map(([state, color]) => (
              <span key={state} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block size-2.5 rounded-full"
                  style={{ backgroundColor: color }}
                />
                <span className="capitalize">{state}</span>
              </span>
            ))}
            {showHazards && (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="inline-block size-2.5 rounded-sm"
                    style={{ backgroundColor: HAZARD_COLORS.high }}
                  />
                  Flood-prone area
                </span>
                <span className="text-[10px] font-semibold text-ink-soft">
                  {t('map.hazardsNote')}
                </span>
              </>
            )}
          </div>
          <p className="mt-1 text-[11px] text-ink-soft">
            Tap empty map space to look up the nearest LGA.
          </p>
          {reverse && (
            <div
              role="status"
              className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink/10 bg-canvas px-3 py-2 text-xs"
            >
              <span>
                {reverse.status === 'loading' && 'Finding the nearest area…'}
                {reverse.status === 'ok' && (
                  <>
                    Nearest LGA:{' '}
                    <strong>{reverse.lga.name}</strong> ({reverse.lga.code}) ·
                    state {reverse.lga.stateCode}
                  </>
                )}
                {reverse.status === 'none' &&
                  'No LGA within 25 km of that point.'}
                {reverse.status === 'error' &&
                  'Could not look up that location. Try again.'}
              </span>
              <button
                type="button"
                className="btn-ghost text-xs"
                onClick={() => setReverse(null)}
              >
                Clear
              </button>
            </div>
          )}
          {focus && (
            <div className="mt-4 rounded-2xl border border-ink/10 bg-canvas p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-bold">
                  {focus.count} report{focus.count === 1 ? '' : 's'} in this spot
                </p>
                <button
                  type="button"
                  className="btn-ghost text-xs"
                  onClick={() => setFocus(null)}
                >
                  Clear
                </button>
              </div>
            </div>
          )}
          <div className="mt-4 space-y-2">
            {visibleItems.map((point) => (
              <button
                key={point.id}
                type="button"
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-ink/10 px-3 py-2 text-left text-sm transition hover:border-primary/40 hover:bg-primary-soft/40"
                onClick={() => onOpenReport && onOpenReport(point.id)}
              >
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="inline-block size-2.5 rounded-full"
                    style={{
                      backgroundColor:
                        STATE_COLORS[point.state] || STATE_COLORS.unverified,
                    }}
                  />
                  <span className="font-medium capitalize">{point.state}</span>
                  <span className="text-ink-soft capitalize">
                    {point.category}
                  </span>
                </span>
                <span className="text-xs text-ink-soft">Open</span>
              </button>
            ))}
            {!visibleItems.length && (
              <p className="text-sm text-ink-soft">
                No public reports in this view yet.
              </p>
            )}
          </div>
          {updatedAt && (
            <p className="mt-4 text-xs text-ink-soft">
              Map updated {updatedAt.toLocaleTimeString('en-NG', { timeZone: 'Africa/Lagos' })}
            </p>
          )}
          <p className="mt-2 text-xs text-ink-soft">
            Points are rounded and hazard zones are illustrative — not an
            emergency warning service.
          </p>
        </>
      )}
    </section>
  );
}
