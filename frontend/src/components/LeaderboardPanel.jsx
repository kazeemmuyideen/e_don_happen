import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { useT } from '../i18n/index.jsx';

const panel = 'rounded-3xl border border-ink/10 bg-white p-5 shadow-sm sm:p-6';
const field =
  'w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary';

export default function LeaderboardPanel({ primaryArea }) {
  const t = useT();
  const [scope, setScope] = useState('national');
  const [days, setDays] = useState(7);
  const [items, setItems] = useState([]);
  const [windowDays, setWindowDays] = useState(7);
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
      const query = new URLSearchParams({ limit: '25', days: String(days) });
      if (scope === 'lga' && primaryArea?.lgaId)
        query.set('lgaId', primaryArea.lgaId);
      else if (scope === 'state' && primaryArea?.stateCode)
        query.set('stateCode', primaryArea.stateCode);
      const data = await api(`/reports/leaderboard?${query}`);
      if (!mounted.current || generation.current !== id) return;
      const nextItems = Array.isArray(data?.items)
        ? data.items
        : Array.isArray(data)
          ? data
          : [];
      setItems(nextItems);
      setWindowDays(Number(data?.windowDays) || days);
    } catch (err) {
      if (mounted.current && generation.current === id)
        setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (mounted.current && generation.current === id) setLoading(false);
    }
  }, [scope, days, primaryArea?.lgaId, primaryArea?.stateCode]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section
      className={`${panel} space-y-4`}
      aria-labelledby="leaderboard-heading"
    >
      <div>
        <h2 id="leaderboard-heading" className="text-xl font-bold">
          {t('leader.title')}
        </h2>
        <p className="mt-2 text-sm text-ink-soft">{t('leader.subtitle')}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-bold">
          {t('leader.scope')}
          <select
            aria-label={t('leader.scope')}
            className={`${field} mt-1`}
            value={scope}
            onChange={(event) => setScope(event.target.value)}
          >
            <option value="national">{t('leader.scopeNational')}</option>
            {primaryArea?.stateCode && (
              <option value="state">
                {t('leader.scopeState')}
                {primaryArea.stateName
                  ? ` · ${primaryArea.stateName}`
                  : ` · ${primaryArea.stateCode}`}
              </option>
            )}
            {primaryArea?.lgaId && (
              <option value="lga">
                {t('leader.scopeLga')}
                {primaryArea.lgaName
                  ? ` · ${primaryArea.lgaName}`
                  : ` · ${primaryArea.lgaId}`}
              </option>
            )}
          </select>
        </label>
        <label className="text-xs font-bold">
          {t('leader.window')}
          <select
            aria-label={t('leader.window')}
            className={`${field} mt-1`}
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
          >
            <option value={7}>{t('leader.window7')}</option>
            <option value={30}>{t('leader.window30')}</option>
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
          Loading…
        </p>
      ) : items.length ? (
        <ol className="divide-y divide-ink/10" data-window-days={windowDays}>
          {items.map((entry, index) => (
            <li key={entry.userId} className="flex items-center gap-4 py-3">
              <span
                aria-hidden
                className={`grid size-9 shrink-0 place-items-center rounded-full text-sm font-black ${
                  (entry.rank ?? index + 1) <= 3
                    ? 'bg-primary-soft text-primary-dark'
                    : 'bg-ink/5 text-ink-soft'
                }`}
              >
                {entry.rank ?? index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">
                  {entry.displayName || 'Resident'}
                </span>
                <span className="block text-xs text-ink-soft">
                  {entry.verifiedReports} {t('leader.verified')} ·{' '}
                  {entry.confirmations} {t('leader.confirms')}
                </span>
              </span>
              <span className="text-lg font-black text-ink">{entry.score}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-ink-soft">{t('leader.empty')}</p>
      )}
    </section>
  );
}
