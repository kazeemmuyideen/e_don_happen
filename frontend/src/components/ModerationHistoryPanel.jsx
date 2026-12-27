import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { formatTimestamp } from '../lib/format.js';

const panel = 'rounded-3xl border border-ink/10 bg-white p-5 shadow-sm';
const field =
  'w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary';

const ACTIONS = [
  'review',
  'approve',
  'reject',
  'merge',
  'split',
  'label',
  'restrict',
  'remove',
  'hide',
  'escalate',
];
const TARGET_TYPES = ['report', 'incident', 'user', 'evidence'];
const APPEAL_STATUSES = ['none', 'pending', 'approved', 'rejected', 'withdrawn'];

function shortId(value) {
  return value ? String(value).slice(0, 8) : '—';
}

function actionClasses(action) {
  if (action === 'approve' || action === 'review')
    return 'bg-green-100 text-green-800';
  if (action === 'reject' || action === 'remove' || action === 'hide')
    return 'bg-red-100 text-red-800';
  if (action === 'escalate' || action === 'restrict')
    return 'bg-amber-100 text-amber-900';
  return 'bg-ink/5 text-ink-soft';
}

export default function ModerationHistoryPanel({ moderatorId, role }) {
  const [stats, setStats] = useState(null);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({
    action: '',
    targetType: '',
    appealStatus: '',
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editReason, setEditReason] = useState('');
  const [editAppeal, setEditAppeal] = useState('none');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [notice, setNotice] = useState('');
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
      if (filters.action) query.set('action', filters.action);
      if (filters.targetType) query.set('targetType', filters.targetType);
      if (filters.appealStatus)
        query.set('appealStatus', filters.appealStatus);
      const [list, counts] = await Promise.all([
        api(`/moderation/actions?${query}`),
        moderatorId
          ? api(`/moderation/stats/${moderatorId}`).catch(() => null)
          : Promise.resolve(null),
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
  }, [page, filters, moderatorId]);

  useEffect(() => {
    void load();
  }, [load]);

  function changeFilter(key, value) {
    setPage(1);
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function startEdit(item) {
    setEditingId(item.id);
    setEditReason(item.reason || '');
    setEditAppeal(item.appealStatus || 'none');
    setSaveError('');
    setNotice('');
  }

  function cancelEdit() {
    setEditingId(null);
    setSaveError('');
  }

  async function saveEdit(event, item) {
    event.preventDefault();
    setSaving(true);
    setSaveError('');
    setNotice('');
    try {
      const payload = { appealStatus: editAppeal };
      const trimmedReason = editReason.trim();
      if (trimmedReason && trimmedReason !== (item.reason || '')) {
        payload.reason = trimmedReason;
      }
      await api(`/moderation/actions/${item.id}`, {
        method: 'PUT',
        body: payload,
      });
      setEditingId(null);
      setNotice('Moderation action updated.');
      await load();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  const pages = Math.max(1, Math.ceil(total / 20));
  const statRows = stats
    ? Object.entries(stats).sort(([, a], [, b]) => Number(b) - Number(a))
    : [];

  return (
    <section
      className={`${panel} space-y-4`}
      aria-labelledby="mod-history-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="mod-history-title" className="text-xl font-bold">
            Moderation history
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Recent moderator decisions with filters, appeals and your own
            activity totals.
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

      {statRows.length > 0 && (
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-ink-soft">
            Your actions
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {statRows.map(([action, count]) => (
              <div key={action} className="rounded-2xl bg-primary-soft/60 p-3">
                <p className="text-xs font-bold capitalize text-ink-soft">
                  {action}
                </p>
                <p className="mt-1 text-2xl font-extrabold">{count}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs font-bold">
          Action
          <select
            className={`${field} mt-1`}
            value={filters.action}
            onChange={(event) => changeFilter('action', event.target.value)}
          >
            <option value="">All actions</option>
            {ACTIONS.map((action) => (
              <option key={action} value={action}>
                {action}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold">
          Target type
          <select
            className={`${field} mt-1`}
            value={filters.targetType}
            onChange={(event) => changeFilter('targetType', event.target.value)}
          >
            <option value="">All targets</option>
            {TARGET_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold">
          Appeal status
          <select
            className={`${field} mt-1`}
            value={filters.appealStatus}
            onChange={(event) =>
              changeFilter('appealStatus', event.target.value)
            }
          >
            <option value="">Any appeal state</option>
            {APPEAL_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </label>
      </div>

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
          Loading moderation history…
        </p>
      ) : items.length ? (
        <ul className="divide-y divide-ink/10">
          {items.map((item) => (
            <li key={item.id} className="py-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${actionClasses(item.action)}`}
                >
                  {item.action}
                </span>
                <span className="text-xs font-bold capitalize text-ink-soft">
                  {item.targetType}
                </span>
                <code className="text-[11px] text-ink-soft">
                  {shortId(item.targetId)}
                </code>
                {item.appealStatus && item.appealStatus !== 'none' && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-900">
                    appeal: {item.appealStatus}
                  </span>
                )}
                <span className="ml-auto text-[11px] text-ink-soft">
                  {formatTimestamp(item.timestamp)}
                </span>
              </div>
              {item.reason && (
                <p className="mt-1.5 text-xs text-ink-soft">{item.reason}</p>
              )}
              <p className="mt-1 text-[11px] text-ink-soft">
                by {shortId(item.actorId)}
              </p>
              {(role === 'super_admin' || item.actorId === moderatorId) &&
                editingId !== item.id && (
                  <button
                    type="button"
                    className="mt-1.5 rounded-full border border-ink/15 px-2.5 py-1 text-[11px] font-bold"
                    onClick={() => startEdit(item)}
                  >
                    Edit
                  </button>
                )}
              {editingId === item.id && (
                <form
                  className="mt-2 space-y-2 rounded-xl bg-primary-soft/40 p-3 text-xs"
                  onSubmit={(event) => saveEdit(event, item)}
                >
                  <label className="block text-xs font-bold">
                    Reason
                    <textarea
                      className={`${field} mt-1`}
                      rows={2}
                      maxLength={1000}
                      minLength={
                        editReason.trim() &&
                        editReason.trim() !== (item.reason || '')
                          ? 10
                          : undefined
                      }
                      value={editReason}
                      onChange={(event) => setEditReason(event.target.value)}
                    />
                  </label>
                  <label className="block text-xs font-bold">
                    Update appeal status
                    <select
                      className={`${field} mt-1`}
                      value={editAppeal}
                      onChange={(event) => setEditAppeal(event.target.value)}
                    >
                      {APPEAL_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </label>
                  {saveError && (
                    <p role="alert" className="font-semibold text-red-700">
                      {saveError}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="btn-primary text-xs"
                      disabled={saving}
                    >
                      {saving ? 'Saving…' : 'Save changes'}
                    </button>
                    <button
                      type="button"
                      className="btn-outline text-xs"
                      disabled={saving}
                      onClick={cancelEdit}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-soft">
          No moderation actions match these filters yet.
        </p>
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
