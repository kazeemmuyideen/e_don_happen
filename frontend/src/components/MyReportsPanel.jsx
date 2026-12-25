import { useCallback, useEffect, useRef, useState } from 'react';
import { api, isOfflineError } from '../lib/api.js';
import { CATEGORIES } from '../data/areas.js';
import ReportOwnerActions from './ReportOwnerActions.jsx';

const field =
  'w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary';
const panel = 'rounded-3xl border border-ink/10 bg-white p-5 shadow-sm sm:p-6';
const STATES = [
  'under_review',
  'unverified',
  'corroborated',
  'verified',
  'disputed',
  'stale',
  'resolved',
  'removed',
];

function toError(value) {
  return value instanceof Error
    ? value
    : new Error(value || 'Something went wrong. Please try again.');
}

export default function MyReportsPanel({ renderReport, refreshKey = 0 }) {
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [filters, setFilters] = useState({ category: '', state: '' });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(null);
  const generation = useRef(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(
    async (before = null, append = false) => {
      const id = ++generation.current;
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);
      try {
        const query = new URLSearchParams({ limit: '20' });
        if (filters.category) query.set('category', filters.category);
        if (filters.state) query.set('state', filters.state);
        if (before) query.set('cursor', before);
        const data = await api(`/reports/mine?${query}`);
        if (!mounted.current || generation.current !== id) return;
        const page = Array.isArray(data)
          ? { items: data, nextCursor: null }
          : data;
        setItems((current) => {
          if (!append) return Array.isArray(page.items) ? page.items : [];
          const merged = new Map(current.map((item) => [item.id, item]));
          for (const item of page.items || []) merged.set(item.id, item);
          return [...merged.values()];
        });
        setCursor(page.nextCursor || null);
        setLoaded(true);
      } catch (err) {
        if (mounted.current && generation.current === id)
          setError(toError(err));
      } finally {
        if (mounted.current && generation.current === id) {
          if (append) setLoadingMore(false);
          else setLoading(false);
        }
      }
    },
    [filters.category, filters.state],
  );

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  function changeFilter(key, value) {
    setItems([]);
    setCursor(null);
    setLoaded(false);
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function clearFilters() {
    setItems([]);
    setCursor(null);
    setLoaded(false);
    setFilters({ category: '', state: '' });
  }

  return (
    <>
      <div className={`${panel} grid gap-3 sm:grid-cols-2`}>
        <label className="text-xs font-bold">
          Category
          <select
            className={`${field} mt-2`}
            value={filters.category}
            onChange={(event) => changeFilter('category', event.target.value)}
          >
            <option value="">All categories</option>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold">
          Status
          <select
            className={`${field} mt-2`}
            value={filters.state}
            onChange={(event) => changeFilter('state', event.target.value)}
          >
            <option value="">All statuses</option>
            {STATES.map((state) => (
              <option key={state} value={state}>
                {state.replace('_', ' ')}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Your report history</h2>
        <span className="text-sm text-ink-soft" aria-live="polite">
          {loaded
            ? `${items.length} loaded${cursor ? ' so far' : ''}`
            : 'Loading…'}
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <span>{error.message}</span>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded-full border border-red-300 px-3 py-1.5 text-xs font-bold hover:bg-red-100"
          >
            {isOfflineError(error) ? 'Reconnect and retry' : 'Retry'}
          </button>
        </div>
      )}

      {loading && !loaded ? (
        <div
          aria-busy="true"
          aria-label="Loading your reports"
          className={`${panel} animate-pulse space-y-3`}
        >
          <div className="h-4 w-1/3 rounded bg-ink/10" />
          <div className="h-4 w-2/3 rounded bg-ink/10" />
          <div className="h-24 rounded-2xl bg-ink/5" />
          <span className="sr-only">Loading your reports</span>
        </div>
      ) : items.length ? (
        items.map((report) => (
          <div key={report.id}>
            {renderReport(report)}
            <ReportOwnerActions
              report={report}
              onUpdated={(updated) =>
                setItems((current) =>
                  current.map((item) =>
                    item.id === updated.id ? { ...item, ...updated } : item,
                  ),
                )
              }
            />
          </div>
        ))
      ) : error ? null : (
        <div className={`${panel} py-12 text-center`}>
          <h3 className="text-lg font-bold">
            {filters.category || filters.state
              ? 'No reports match these filters'
              : 'No reports yet'}
          </h3>
          <p className="mt-2 text-sm text-ink-soft">
            {filters.category || filters.state
              ? 'Clear a filter to see more of your report history.'
              : 'Publish an observation to start your report history.'}
          </p>
          {(filters.category || filters.state) && (
            <button
              type="button"
              className="btn-outline mt-5"
              onClick={clearFilters}
            >
              Clear filters
            </button>
          )}
        </div>
      )}

      {cursor && !loading && (
        <button
          type="button"
          className="btn-outline"
          disabled={loadingMore}
          onClick={() => void load(cursor, true)}
        >
          {loadingMore ? 'Loading more…' : 'Load more reports'}
        </button>
      )}
    </>
  );
}
