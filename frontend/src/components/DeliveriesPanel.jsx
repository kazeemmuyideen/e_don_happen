import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { sinceForWindow } from '../lib/feed.js';
import { useT } from '../i18n/index.jsx';

const panel = 'rounded-3xl border border-ink/10 bg-white p-5 shadow-sm';
const field =
  'w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary';

const STATES = ['queued', 'sent', 'delivered', 'failed', 'acknowledged'];
const CHANNELS = ['push', 'sms', 'email', 'voice', 'ussd'];
const STAT_WINDOWS = [
  { value: '', label: 'All time' },
  { value: '1', label: 'Last 24 hours' },
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
];

function stateClasses(state) {
  if (state === 'failed') return 'bg-red-100 text-red-800';
  if (state === 'delivered' || state === 'acknowledged')
    return 'bg-green-100 text-green-800';
  if (state === 'sent') return 'bg-blue-100 text-blue-800';
  return 'bg-amber-100 text-amber-900';
}

function shortId(value) {
  return value ? String(value).slice(0, 8) : '—';
}

export default function DeliveriesPanel() {
  const t = useT();
  const [stats, setStats] = useState(null);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({
    deliveryState: '',
    channel: '',
    recipientId: '',
    incidentIdOrSosId: '',
  });
  const [statsWindow, setStatsWindow] = useState('');
  const [recipientDraft, setRecipientDraft] = useState('');
  const [correlationDraft, setCorrelationDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [retrying, setRetrying] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [detailId, setDetailId] = useState('');
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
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
      const query = new URLSearchParams({ page: String(page), limit: '20' });
      if (filters.deliveryState) query.set('deliveryState', filters.deliveryState);
      if (filters.channel) query.set('channel', filters.channel);
      if (filters.recipientId) query.set('recipientId', filters.recipientId);
      if (filters.incidentIdOrSosId)
        query.set('incidentIdOrSosId', filters.incidentIdOrSosId);
      const since = sinceForWindow(statsWindow);
      const statsPath = since
        ? `/notifications/stats?since=${encodeURIComponent(since)}`
        : '/notifications/stats';
      const [list, counts] = await Promise.all([
        api(`/notifications/deliveries?${query}`),
        api(statsPath).catch(() => null),
      ]);
      if (!mounted.current || generation.current !== id) return;
      setItems(Array.isArray(list?.data) ? list.data : []);
      setTotal(Number(list?.total) || 0);
      setStats(counts && typeof counts === 'object' ? counts : null);
    } catch (err) {
      if (mounted.current && generation.current === id)
        setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (mounted.current && generation.current === id) setLoading(false);
    }
  }, [page, filters, statsWindow]);

  useEffect(() => {
    void load();
  }, [load]);

  function changeFilter(key, value) {
    setPage(1);
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function applyLookup(event) {
    event.preventDefault();
    setPage(1);
    setFilters((current) => ({
      ...current,
      recipientId: recipientDraft.trim(),
      incidentIdOrSosId: correlationDraft.trim(),
    }));
  }

  async function retryFailed() {
    setRetrying(true);
    setNotice('');
    setError('');
    try {
      const result = await api('/notifications/deliveries/retry?maxAttempts=3', {
        method: 'POST',
      });
      setNotice(t('deliveries.retried', { count: result?.retried ?? 0 }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRetrying(false);
    }
  }

  async function toggleDetail(item) {
    if (detailId === item.id) {
      setDetailId('');
      setDetail(null);
      setDetailError('');
      return;
    }
    setDetailId(item.id);
    setDetail(null);
    setDetailError('');
    setDetailLoading(true);
    try {
      const data = await api(`/notifications/deliveries/${item.id}`);
      setDetail(data);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : String(err));
    } finally {
      setDetailLoading(false);
    }
  }

  async function markAcknowledged(item) {
    setBusyId(item.id);
    setNotice('');
    setError('');
    try {
      await api(`/notifications/deliveries/${item.id}/acknowledged`, {
        method: 'PUT',
      });
      setNotice(t('deliveries.acknowledged'));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId('');
    }
  }

  const pages = Math.max(1, Math.ceil(total / 20));

  return (
    <section className={`${panel} space-y-4`} aria-labelledby="deliveries-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="deliveries-title" className="text-xl font-bold">
            {t('deliveries.title')}
          </h2>
          <p className="mt-1 text-sm text-ink-soft">{t('deliveries.subtitle')}</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className="btn-outline text-sm"
            disabled={loading}
            onClick={() => void load()}
          >
            {t('deliveries.refresh')}
          </button>
          <button
            type="button"
            className="btn-primary text-sm"
            disabled={retrying}
            onClick={() => void retryFailed()}
          >
            {retrying ? '…' : t('deliveries.retry')}
          </button>
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {STATES.map((state) => (
            <div key={state} className="rounded-2xl bg-primary-soft/60 p-3">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-soft">
                {state}
              </p>
              <p className="mt-1 text-2xl font-extrabold">
                {stats[state] ?? 0}
              </p>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs font-bold">
          State
          <select
            className={`${field} mt-1`}
            value={filters.deliveryState}
            onChange={(event) => changeFilter('deliveryState', event.target.value)}
          >
            <option value="">All states</option>
            {STATES.map((state) => (
              <option key={state} value={state}>
                {state}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold">
          Channel
          <select
            className={`${field} mt-1`}
            value={filters.channel}
            onChange={(event) => changeFilter('channel', event.target.value)}
          >
            <option value="">All channels</option>
            {CHANNELS.map((channel) => (
              <option key={channel} value={channel}>
                {channel}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold">
          Stats window
          <select
            className={`${field} mt-1`}
            value={statsWindow}
            onChange={(event) => setStatsWindow(event.target.value)}
          >
            {STAT_WINDOWS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <form
        className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        onSubmit={applyLookup}
      >
        <label className="text-xs font-bold">
          Recipient ID
          <input
            className={`${field} mt-1`}
            value={recipientDraft}
            placeholder="UUID"
            onChange={(event) => setRecipientDraft(event.target.value)}
          />
        </label>
        <label className="text-xs font-bold">
          Incident / SOS ID
          <input
            className={`${field} mt-1`}
            value={correlationDraft}
            placeholder="UUID"
            onChange={(event) => setCorrelationDraft(event.target.value)}
          />
        </label>
        <button type="submit" className="btn-outline text-sm">
          Apply lookup
        </button>
      </form>

      {notice && (
        <p role="status" className="text-sm font-semibold text-primary-dark">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm font-semibold text-red-700">
          {error}
        </p>
      )}

      {loading && !items.length ? (
        <p role="status" className="text-sm text-ink-soft">
          Loading…
        </p>
      ) : items.length ? (
        <ul className="divide-y divide-ink/10">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center gap-3 py-3 text-sm"
            >
              <span className="font-mono text-xs text-ink-soft">
                {shortId(item.id)}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${stateClasses(item.deliveryState)}`}
              >
                {item.deliveryState}
              </span>
              <span className="rounded-full bg-ink/5 px-2 py-0.5 text-[10px] font-bold uppercase text-ink-soft">
                {item.channel}
              </span>
              <span className="text-xs text-ink-soft">
                {item.provider || 'local'} · attempt {item.attempt ?? 1}
              </span>
              <span className="min-w-0 flex-1 truncate text-xs text-ink-soft">
                {item.payload?.title || item.payload?.body || ''}
              </span>
              <span className="text-xs text-ink-soft">
                {item.createdAt ? new Date(item.createdAt).toLocaleString() : ''}
              </span>
              {item.deliveryState !== 'acknowledged' && (
                <button
                  type="button"
                  className="rounded-full border border-ink/15 px-2.5 py-1 text-xs font-bold disabled:opacity-40"
                  disabled={busyId === item.id}
                  onClick={() => void markAcknowledged(item)}
                >
                  {t('deliveries.markAck')}
                </button>
              )}
              <button
                type="button"
                className="rounded-full border border-ink/15 px-2.5 py-1 text-xs font-bold disabled:opacity-40"
                disabled={detailLoading && detailId === item.id}
                onClick={() => void toggleDetail(item)}
              >
                {detailId === item.id ? 'Hide' : 'Details'}
              </button>
              {detailId === item.id && detailLoading && (
                <p className="w-full text-xs text-ink-soft" role="status">
                  Loading delivery…
                </p>
              )}
              {detailId === item.id && detailError && (
                <p className="w-full text-xs font-semibold text-red-700" role="alert">
                  {detailError}
                </p>
              )}
              {detailId === item.id && detail && (
                <div className="w-full space-y-1 rounded-xl bg-ink/5 p-3 text-xs">
                  <p className="font-mono break-all">
                    Recipient {detail.recipientId}
                  </p>
                  {detail.incidentIdOrSosId && (
                    <p className="font-mono break-all">
                      Correlated {detail.incidentIdOrSosId}
                    </p>
                  )}
                  {detail.payload?.body && <p>{detail.payload.body}</p>}
                  <p>
                    Push: {detail.pushState || 'none'} · attempts{' '}
                    {detail.pushAttempts ?? 0}
                    {detail.pushNextAttemptAt
                      ? ` · next ${new Date(detail.pushNextAttemptAt).toLocaleString()}`
                      : ''}
                  </p>
                  {detail.timestamps && (
                    <p>Timestamps: {JSON.stringify(detail.timestamps)}</p>
                  )}
                  {detail.costMetadata && (
                    <p>Cost: {JSON.stringify(detail.costMetadata)}</p>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-soft">{t('deliveries.empty')}</p>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-between gap-3">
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
    </section>
  );
}
