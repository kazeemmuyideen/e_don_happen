import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { formatTimestamp } from '../lib/format.js';

const panel = 'rounded-3xl border border-ink/10 bg-white p-5 shadow-sm';
const field =
  'w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary';

const SOURCES = ['api', 'sos', 'scanner'];
const PAGE_SIZE = 20;

function shortId(value) {
  return value ? String(value).slice(0, 8) : '—';
}

function sourceClasses(source) {
  if (source === 'scanner') return 'bg-purple-100 text-purple-800';
  if (source === 'sos') return 'bg-red-100 text-red-800';
  return 'bg-ink/5 text-ink-soft';
}

export default function AuditLogPanel() {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ action: '', source: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const generation = useRef(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    const id = ++generation.current;
    setLoading(true);
    setError('');
    try {
      const query = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String((page - 1) * PAGE_SIZE),
      });
      if (filters.action.trim()) query.set('action', filters.action.trim());
      if (filters.source) query.set('source', filters.source);
      const result = await api(`/analytics/audit-logs?${query}`);
      if (!mounted.current || generation.current !== id) return;
      setItems(Array.isArray(result?.items) ? result.items : []);
      setTotal(Number(result?.total) || 0);
    } catch (err) {
      if (mounted.current && generation.current === id)
        setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (mounted.current && generation.current === id) setLoading(false);
    }
  }, [page, filters]);

  useEffect(() => {
    void load();
  }, [load]);

  function changeFilter(key, value) {
    setPage(1);
    setFilters((current) => ({ ...current, [key]: value }));
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <section className={`${panel} space-y-4`} aria-labelledby="audit-log-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="audit-log-title" className="text-xl font-bold">
            Audit log
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Every sensitive action recorded across moderation, accounts,
            communities, billing and incidents.
          </p>
        </div>
        <button
          type="button"
          className="btn-outline text-sm"
          disabled={loading}
          onClick={() => void load()}
        >
          Refresh
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-bold">
          Action contains
          <input
            className={`${field} mt-1`}
            value={filters.action}
            onChange={(event) => changeFilter('action', event.target.value)}
            placeholder="e.g. moderation, auth, community"
          />
        </label>
        <label className="text-xs font-bold">
          Source
          <select
            className={`${field} mt-1`}
            value={filters.source}
            onChange={(event) => changeFilter('source', event.target.value)}
          >
            <option value="">All sources</option>
            {SOURCES.map((source) => (
              <option key={source} value={source}>
                {source}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && (
        <p role="alert" className="text-sm font-semibold text-red-700">
          {error}
        </p>
      )}

      {loading && !items.length ? (
        <p role="status" className="text-sm text-ink-soft">
          Loading audit log…
        </p>
      ) : items.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-ink/10 text-xs uppercase tracking-wider text-ink-soft">
                <th className="py-2 pr-3 font-bold">When</th>
                <th className="py-2 pr-3 font-bold">Actor</th>
                <th className="py-2 pr-3 font-bold">Action</th>
                <th className="py-2 pr-3 font-bold">Target</th>
                <th className="py-2 font-bold">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/10">
              {items.map((item) => (
                <tr key={item.id} className="align-top">
                  <td className="py-2.5 pr-3 text-xs text-ink-soft">
                    {formatTimestamp(item.timestamp)}
                  </td>
                  <td className="py-2.5 pr-3 text-xs">
                    <span className="font-bold">
                      {item.actorName || shortId(item.actorId)}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3">
                    <span className="font-mono text-xs font-bold">
                      {item.action}
                    </span>
                    <span
                      className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${sourceClasses(item.source)}`}
                    >
                      {item.source}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-xs text-ink-soft">
                    {shortId(item.targetId)}
                  </td>
                  <td className="max-w-xs py-2.5 text-xs text-ink-soft">
                    {item.reason || ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-ink-soft">
          No audit events match these filters.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs text-ink-soft">
          {total} event{total === 1 ? '' : 's'}
        </span>
        {pages > 1 && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="btn-outline text-sm"
              disabled={page <= 1 || loading}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >
              ←
            </button>
            <span className="text-xs font-bold text-ink-soft">
              {page} / {pages}
            </span>
            <button
              type="button"
              className="btn-outline text-sm"
              disabled={page >= pages || loading}
              onClick={() => setPage((value) => value + 1)}
            >
              →
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
