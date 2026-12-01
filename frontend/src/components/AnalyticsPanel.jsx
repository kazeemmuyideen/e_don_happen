import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { formatTimestamp } from '../lib/format.js';

const panel = 'rounded-3xl border border-ink/10 bg-white p-5 shadow-sm';

function Stat({ label, value, hint }) {
  return (
    <div className="rounded-2xl bg-primary-soft/60 p-3">
      <p className="text-xs font-bold uppercase tracking-wider text-ink-soft">
        {label}
      </p>
      <p className="mt-1 text-2xl font-extrabold">{value ?? '—'}</p>
      {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
    </div>
  );
}

function Breakdown({ title, rows }) {
  const top = Array.isArray(rows) ? rows.slice(0, 4) : [];
  return (
    <div>
      <h3 className="text-sm font-bold">{title}</h3>
      {top.length ? (
        <ul className="mt-2 space-y-1 text-xs">
          {top.map((row) => (
            <li key={row.key} className="flex justify-between gap-2">
              <span className="truncate capitalize text-ink-soft">
                {row.key || 'unknown'}
              </span>
              <span className="font-bold">{row.count}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-ink-soft">No activity in this window.</p>
      )}
    </div>
  );
}

export default function AnalyticsPanel({ role, compact = false }) {
  const [days, setDays] = useState(7);
  const [stats, setStats] = useState(null);
  const [audit, setAudit] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [reports, notifications, sos, incidents, auditLogs] = await Promise.all([
        api(`/analytics/reports?sinceDays=${days}`),
        api(`/analytics/notifications?sinceDays=${days}`),
        api(`/analytics/sos?sinceDays=${days}`),
        api('/analytics/incidents'),
        role === 'super_admin'
          ? api('/analytics/audit-logs?limit=5').catch(() => null)
          : Promise.resolve(null),
      ]);
      setStats({ reports, notifications, sos, incidents });
      setAudit(auditLogs);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [days, role]);

  useEffect(() => {
    if (!['moderator', 'super_admin'].includes(role)) return undefined;
    void load();
    return undefined;
  }, [load, role]);

  if (!['moderator', 'super_admin'].includes(role)) return null;

  return (
    <section aria-labelledby="analytics-heading" className={`${panel} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="analytics-heading" className="text-xl font-bold">
            Analytics snapshot
          </h2>
          <p className="mt-1 text-xs text-ink-soft">
            Counts from the existing reporting, delivery, incident and SOS feeds.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="analytics-window" className="text-xs font-bold">
            Window
          </label>
          <select
            id="analytics-window"
            className="rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary"
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
          >
            {[7, 30, 90].map((value) => (
              <option key={value} value={value}>
                {value} days
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn-outline"
            disabled={loading}
            onClick={() => void load()}
          >
            {loading ? 'Loading…' : 'Refresh'}
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
          {error instanceof Error ? error.message : String(error)}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label={`Reports (${days}d)`}
          value={stats?.reports?.total}
          hint={`${stats?.reports?.last24h ?? 0} in the last 24h`}
        />
        <Stat
          label={`Deliveries (${days}d)`}
          value={stats?.notifications?.total}
          hint={`${stats?.notifications?.last24h ?? 0} in the last 24h`}
        />
        <Stat
          label={`SOS (${days}d)`}
          value={stats?.sos?.total}
          hint={`${stats?.sos?.last24h ?? 0} in the last 24h`}
        />
        <Stat
          label="Incidents"
          value={stats?.incidents?.total}
          hint={`${stats?.incidents?.byVerification?.find((row) => row.key === 'Verified')?.count ?? 0} verified`}
        />
      </div>
      {!compact && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Breakdown title="Reports by state" rows={stats?.reports?.byState} />
          <Breakdown title="Reports by category" rows={stats?.reports?.byCategory} />
          <Breakdown
            title="Delivery states"
            rows={stats?.notifications?.byDeliveryState}
          />
          <Breakdown title="SOS by state" rows={stats?.sos?.byState} />
        </div>
      )}
      {role === 'super_admin' && (
        <div>
          <h3 className="text-sm font-bold">Recent audit activity</h3>
          {audit?.items?.length ? (
            <ul className="mt-2 space-y-2">
              {audit.items.map((entry) => (
                <li
                  key={entry.id}
                  className="rounded-xl border border-ink/10 px-3 py-2 text-xs"
                >
                  <span className="font-bold">{entry.action}</span> |{' '}
                  {entry.actorName || 'System'} |{' '}
                  {formatTimestamp(entry.timestamp)}
                  {entry.reason ? ` | ${entry.reason}` : ''}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-ink-soft">
              {audit
                ? 'No audit activity recorded.'
                : 'Audit activity is not available right now.'}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
