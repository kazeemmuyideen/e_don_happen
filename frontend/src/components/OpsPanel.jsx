import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { CATEGORIES, categoryMeta } from '../data/areas.js';
import { formatTimestamp } from '../lib/format.js';

const panel = 'rounded-3xl border border-ink/10 bg-white p-5 shadow-sm sm:p-6';
const field =
  'w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary';

const EMPTY_DRAFT = {
  category: 'community',
  summary: '',
  severity: 'Medium',
  latitude: '',
  longitude: '',
  reportIds: [],
};

function Stat({ label, value, hint }) {
  return (
    <div className={panel}>
      <p className="text-xs font-bold uppercase tracking-wider text-ink-soft">
        {label}
      </p>
      <p className="mt-2 text-3xl font-extrabold">{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
    </div>
  );
}

function Breakdown({ title, rows }) {
  return (
    <div className={panel}>
      <h3 className="font-bold">{title}</h3>
      <dl className="mt-3 space-y-2 text-sm">
        {rows?.length ? (
          rows.map((row) => (
            <div key={row.key} className="flex justify-between gap-3">
              <dt className="capitalize text-ink-soft">{row.key || 'unknown'}</dt>
              <dd className="font-bold">{row.count}</dd>
            </div>
          ))
        ) : (
          <p className="text-ink-soft">No activity in this window.</p>
        )}
      </dl>
    </div>
  );
}

function shortId(id) {
  return id?.slice(0, 8) || 'unknown';
}

export default function OpsPanel({ superAdmin = false }) {
  const [reports, setReports] = useState(null);
  const [notifications, setNotifications] = useState(null);
  const [incidents, setIncidents] = useState(null);
  const [sos, setSos] = useState(null);
  const [queue, setQueue] = useState([]);
  const [appeals, setAppeals] = useState([]);
  const [recentReports, setRecentReports] = useState([]);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [incidentEdits, setIncidentEdits] = useState({});
  const [linkSelections, setLinkSelections] = useState({});
  const [appealReasons, setAppealReasons] = useState({});
  const [alertDrafts, setAlertDrafts] = useState({});
  const [incidentDeliveries, setIncidentDeliveries] = useState({});
  const [deliveryLoadingId, setDeliveryLoadingId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    const [
      reportStats,
      notificationStats,
      incidentStats,
      sosStats,
      incidentList,
      recent,
      pendingAppeals,
    ] = await Promise.all([
      api('/analytics/reports?sinceDays=7'),
      api('/analytics/notifications?sinceDays=7'),
      api('/analytics/incidents'),
      api('/analytics/sos?sinceDays=7'),
      api('/incidents?limit=50'),
      api('/reports?limit=20').catch(() => []),
      api('/moderation/appeals/pending').catch(() => []),
    ]);
    setReports(reportStats);
    setNotifications(notificationStats);
    setIncidents(incidentStats);
    setSos(sosStats);
    setQueue(incidentList.items);
    setRecentReports(Array.isArray(recent) ? recent : []);
    setAppeals(Array.isArray(pendingAppeals) ? pendingAppeals : []);
  }, []);

  useEffect(() => {
    let active = true;
    load().catch((err) => {
      if (active) setError(err.message);
    });
    return () => {
      active = false;
    };
  }, [load]);

  async function run(work, success) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await work();
      await load();
      if (success) setNotice(success);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function verify(incident, verificationState) {
    return run(
      () =>
        api(`/incidents/${incident.id}/verification`, {
          method: 'PUT',
          body: { verificationState },
        }),
      `Incident marked ${verificationState}.`,
    );
  }

  function toggleDraftReport(reportId) {
    setDraft((current) => {
      const selected = current.reportIds.includes(reportId);
      const report = recentReports.find((item) => item.id === reportId);
      const coordinates = report?.coordinates?.coordinates;
      return {
        ...current,
        category:
          !selected && current.reportIds.length === 0 && report
            ? report.category
            : current.category,
        reportIds: selected
          ? current.reportIds.filter((id) => id !== reportId)
          : [...current.reportIds, reportId],
        ...(!selected &&
        coordinates &&
        (!current.latitude || !current.longitude)
          ? {
              latitude: String(coordinates[1]),
              longitude: String(coordinates[0]),
            }
          : {}),
      };
    });
  }

  async function createIncident(event) {
    event.preventDefault();
    const latitude = Number(draft.latitude);
    const longitude = Number(draft.longitude);
    await run(async () => {
      if (draft.summary.trim().length < 10)
        throw new Error('Add an incident summary of at least 10 characters.');
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude))
        throw new Error('Enter a valid latitude and longitude.');
      await api('/incidents', {
        method: 'POST',
        body: {
          canonicalCategory: draft.category,
          summary: draft.summary.trim(),
          severity: draft.severity,
          latitude,
          longitude,
          reportIds: draft.reportIds,
        },
      });
      setDraft(EMPTY_DRAFT);
    }, 'Incident group created.');
  }

  function editFor(incident) {
    return (
      incidentEdits[incident.id] || {
        summary: incident.summary,
        severity: incident.severity,
        status: incident.status,
      }
    );
  }

  function updateEdit(incident, key, value) {
    setIncidentEdits((current) => ({
      ...current,
      [incident.id]: {
        summary: incident.summary,
        severity: incident.severity,
        status: incident.status,
        ...(current[incident.id]),
        [key]: value,
      },
    }));
  }

  async function saveIncident(incident) {
    const edit = editFor(incident);
    await run(async () => {
      if (edit.summary.trim().length < 10)
        throw new Error('The incident summary needs at least 10 characters.');
      await api(`/incidents/${incident.id}`, {
        method: 'PUT',
        body: {
          summary: edit.summary.trim(),
          severity: edit.severity,
          status: edit.status,
        },
      });
      setIncidentEdits((current) => {
        const next = { ...current };
        delete next[incident.id];
        return next;
      });
    }, 'Incident updated.');
  }

  function toggleLink(incidentId, reportId) {
    setLinkSelections((current) => {
      const selected = current[incidentId] || [];
      return {
        ...current,
        [incidentId]: selected.includes(reportId)
          ? selected.filter((id) => id !== reportId)
          : [...selected, reportId],
      };
    });
  }

  async function linkReports(incident) {
    const reportIds = linkSelections[incident.id] || [];
    await run(async () => {
      if (!reportIds.length)
        throw new Error('Select at least one report to link.');
      await api(`/incidents/${incident.id}/reports`, {
        method: 'POST',
        body: { reportIds },
      });
      setLinkSelections((current) => ({ ...current, [incident.id]: [] }));
    }, 'Reports linked to the incident.');
  }

  function unlinkReport(incident, reportId) {
    return run(
      () =>
        api(`/incidents/${incident.id}/reports/${reportId}`, {
          method: 'DELETE',
        }),
      'Report unlinked from the incident.',
    );
  }

  function updateAlertDraft(incidentId, patch) {
    setAlertDrafts((current) => ({
      ...current,
      [incidentId]: {
        title: '',
        body: '',
        priority: 'normal',
        ...current[incidentId],
        ...patch,
      },
    }));
  }

  async function sendAlert(incident) {
    const draft = alertDrafts[incident.id] || {
      title: '',
      body: '',
      priority: 'normal',
    };
    const coords = incident.canonicalLocation?.coordinates;
    await run(async () => {
      if (!draft.title.trim() || !draft.body.trim())
        throw new Error('Enter an alert title and message.');
      if (!Array.isArray(coords) || coords.length !== 2)
        throw new Error('This incident has no location to alert around.');
      const results = await api('/notifications/enqueue', {
        method: 'POST',
        body: {
          incidentIdOrSosId: incident.id,
          category: incident.canonicalCategory,
          latitude: Number(coords[1]),
          longitude: Number(coords[0]),
          priority: draft.priority,
          title: draft.title.trim(),
          body: draft.body.trim(),
        },
      });
      const enqueued = (Array.isArray(results) ? results : []).filter(
        (result) => result.status === 'enqueued',
      ).length;
      setAlertDrafts((current) => {
        const next = { ...current };
        delete next[incident.id];
        return next;
      });
      setNotice(
        enqueued
          ? `Alert queued for ${enqueued} subscriber(s).`
          : 'No matching subscriptions for this alert.',
      );
    });
  }

  async function loadIncidentDeliveries(incidentId) {
    setDeliveryLoadingId(incidentId);
    setError('');
    try {
      const data = await api(
        `/notifications/deliveries/incident/${incidentId}`,
      );
      setIncidentDeliveries((current) => ({
        ...current,
        [incidentId]: Array.isArray(data) ? data : [],
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setDeliveryLoadingId('');
    }
  }

  function setAppealReason(actionId, value) {
    setAppealReasons((current) => ({ ...current, [actionId]: value }));
  }

  async function reviewAppeal(action, decision) {
    const reason = (appealReasons[action.id] || '').trim();
    await run(async () => {
      if (reason.length < 10)
        throw new Error(
          'Enter an appeal review reason of at least 10 characters.',
        );
      await api(`/moderation/appeals/${action.id}/review`, {
        method: 'PUT',
        body: { decision, reason },
      });
      setAppealReasons((current) => {
        const next = { ...current };
        delete next[action.id];
        return next;
      });
    }, `Appeal ${decision}.`);
  }

  const linkedIds = (incident) =>
    new Set((incident.reportLinks || []).map((link) => link.reportId));

  return (
    <div className="space-y-5">
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-green-200 bg-white p-3 text-sm text-green-800"
        >
          {notice}
        </p>
      )}
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Operations snapshot</h2>
        <button className="btn-outline" disabled={busy} onClick={() => run()}>
          Refresh
        </button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Reports (7d)"
          value={reports?.total ?? '—'}
          hint={`${reports?.last24h ?? 0} in the last 24h`}
        />
        <Stat
          label="Deliveries (7d)"
          value={notifications?.total ?? '—'}
          hint={`${notifications?.last24h ?? 0} in the last 24h`}
        />
        <Stat
          label="Incidents"
          value={incidents?.total ?? '—'}
          hint={`${incidents?.byVerification?.find((r) => r.key === 'Verified')?.count ?? 0} verified`}
        />
        <Stat
          label="SOS (7d)"
          value={sos?.total ?? '—'}
          hint={`${sos?.last24h ?? 0} in the last 24h`}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Breakdown title="Reports by state" rows={reports?.byState} />
        <Breakdown title="Reports by category" rows={reports?.byCategory} />
        <Breakdown
          title="Notification delivery"
          rows={notifications?.byDeliveryState}
        />
        <Breakdown title="SOS by state" rows={sos?.byState} />
      </div>

      <div className={`${panel} space-y-4`}>
        <div>
          <h2 className="text-xl font-bold">Incident grouping</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Create incident groups, link reports, and update or verify the group.
          </p>
        </div>
        <form
          onSubmit={createIncident}
          className="space-y-3 rounded-2xl border border-ink/10 p-4"
        >
          <h3 className="font-bold">Create incident</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-bold">
              Category
              <select
                className={`${field} mt-1`}
                value={draft.category}
                onChange={(event) =>
                  setDraft({ ...draft, category: event.target.value })
                }
              >
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {categoryMeta(category).label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-bold">
              Severity
              <select
                className={`${field} mt-1`}
                value={draft.severity}
                onChange={(event) =>
                  setDraft({ ...draft, severity: event.target.value })
                }
              >
                {['Low', 'Medium', 'High', 'Critical'].map((severity) => (
                  <option key={severity} value={severity}>
                    {severity}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-bold sm:col-span-2">
              Summary
              <textarea
                className={`${field} mt-1`}
                minLength={10}
                maxLength={2000}
                required
                value={draft.summary}
                onChange={(event) =>
                  setDraft({ ...draft, summary: event.target.value })
                }
                placeholder="Describe the shared incident across the linked reports"
              />
            </label>
            <label className="text-sm font-bold">
              Latitude
              <input
                className={`${field} mt-1`}
                type="number"
                step="any"
                min="-90"
                max="90"
                required
                value={draft.latitude}
                onChange={(event) =>
                  setDraft({ ...draft, latitude: event.target.value })
                }
              />
            </label>
            <label className="text-sm font-bold">
              Longitude
              <input
                className={`${field} mt-1`}
                type="number"
                step="any"
                min="-180"
                max="180"
                required
                value={draft.longitude}
                onChange={(event) =>
                  setDraft({ ...draft, longitude: event.target.value })
                }
              />
            </label>
          </div>
          <fieldset className="rounded-xl border border-ink/10 p-3">
            <legend className="px-1 text-xs font-bold uppercase tracking-wider text-ink-soft">
              Link reports (optional)
            </legend>
            <p className="mb-2 text-xs text-ink-soft">
              Select a report to reuse its category and coordinates.
            </p>
            <div className="max-h-48 space-y-2 overflow-auto">
              {recentReports.length ? (
                recentReports.map((report) => (
                  <label
                    key={report.id}
                    className="flex items-start gap-2 text-xs"
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={draft.reportIds.includes(report.id)}
                      onChange={() => toggleDraftReport(report.id)}
                    />
                    <span>
                      <span className="font-bold capitalize">
                        {report.category}
                      </span>{' '}
                      | {report.description?.slice(0, 100)}
                    </span>
                  </label>
                ))
              ) : (
                <p className="text-xs text-ink-soft">No recent reports.</p>
              )}
            </div>
          </fieldset>
          <button className="btn-primary" disabled={busy}>
            {busy ? 'Saving…' : 'Create incident'}
          </button>
        </form>

        {queue.length ? (
          queue.map((incident) => {
            const edit = editFor(incident);
            const alreadyLinked = linkedIds(incident);
            const alertDraft = alertDrafts[incident.id] || {
              title: '',
              body: '',
              priority: 'normal',
            };
            return (
              <article
                key={incident.id}
                className="space-y-3 rounded-2xl border border-ink/10 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold capitalize">
                    {incident.canonicalCategory} | {incident.severity}
                  </h3>
                  <span className="text-xs font-bold text-ink-soft">
                    {incident.status} | {incident.verificationState}
                  </span>
                </div>
                <p className="text-sm">{incident.summary}</p>
                <p className="text-xs text-ink-soft">
                  {incident.reportLinks?.length || 0} linked reports
                </p>

                <div className="grid gap-2 sm:grid-cols-3">
                  <label className="text-xs font-bold">
                    Status
                    <select
                      className={`${field} mt-1`}
                      value={edit.status}
                      onChange={(event) =>
                        updateEdit(incident, 'status', event.target.value)
                      }
                    >
                      {['Open', 'Monitoring', 'Resolved', 'Closed'].map(
                        (status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                  <label className="text-xs font-bold">
                    Severity
                    <select
                      className={`${field} mt-1`}
                      value={edit.severity}
                      onChange={(event) =>
                        updateEdit(incident, 'severity', event.target.value)
                      }
                    >
                      {['Low', 'Medium', 'High', 'Critical'].map((severity) => (
                        <option key={severity} value={severity}>
                          {severity}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-bold">
                    Summary
                    <input
                      className={`${field} mt-1`}
                      minLength={10}
                      maxLength={2000}
                      value={edit.summary}
                      onChange={(event) =>
                        updateEdit(incident, 'summary', event.target.value)
                      }
                    />
                  </label>
                </div>
                <button
                  type="button"
                  className="btn-outline"
                  disabled={busy}
                  onClick={() => saveIncident(incident)}
                >
                  Save incident details
                </button>

                <div className="flex flex-wrap gap-2">
                  {['Verified', 'Disputed', 'Unverified'].map((state) => (
                    <button
                      key={state}
                      className="btn-outline"
                      disabled={busy || incident.verificationState === state}
                      onClick={() => verify(incident, state)}
                    >
                      Mark {state}
                    </button>
                  ))}
                </div>

                {superAdmin && (
                  <form
                    className="space-y-2 rounded-2xl border border-dashed border-primary/40 bg-primary-soft/30 p-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void sendAlert(incident);
                    }}
                  >
                    <p className="text-xs font-bold uppercase tracking-wider text-ink-soft">
                      Notify subscribers
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className="text-xs font-bold">
                        Alert title
                        <input
                          className={`${field} mt-1`}
                          maxLength={120}
                          value={alertDraft.title}
                          onChange={(event) =>
                            updateAlertDraft(incident.id, {
                              title: event.target.value,
                            })
                          }
                        />
                      </label>
                      <label className="text-xs font-bold">
                        Alert priority
                        <select
                          className={`${field} mt-1`}
                          value={alertDraft.priority}
                          onChange={(event) =>
                            updateAlertDraft(incident.id, {
                              priority: event.target.value,
                            })
                          }
                        >
                          {['low', 'normal', 'high', 'critical'].map(
                            (priority) => (
                              <option key={priority} value={priority}>
                                {priority}
                              </option>
                            ),
                          )}
                        </select>
                      </label>
                    </div>
                    <label className="text-xs font-bold">
                      Alert message
                      <textarea
                        className={`${field} mt-1`}
                        rows={2}
                        maxLength={500}
                        value={alertDraft.body}
                        onChange={(event) =>
                          updateAlertDraft(incident.id, {
                            body: event.target.value,
                          })
                        }
                      />
                    </label>
                    <button
                      type="submit"
                      className="btn-primary text-xs"
                      disabled={busy}
                    >
                      {busy ? 'Sending…' : 'Send alert'}
                    </button>
                  </form>
                )}

                {incident.reportLinks?.length > 0 && (
                  <ul className="space-y-1 text-xs">
                    {incident.reportLinks.map((link) => (
                      <li
                        key={link.reportId}
                        className="flex items-center justify-between gap-2 rounded-lg bg-primary-soft/40 px-2 py-1"
                      >
                        <span className="font-mono">
                          Report {shortId(link.reportId)}
                        </span>
                        <button
                          type="button"
                          className="font-bold underline"
                          disabled={busy}
                          onClick={() => unlinkReport(incident, link.reportId)}
                        >
                          Unlink
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                <div>
                  <button
                    type="button"
                    className="btn-outline text-xs"
                    disabled={deliveryLoadingId === incident.id}
                    onClick={() => void loadIncidentDeliveries(incident.id)}
                  >
                    {deliveryLoadingId === incident.id
                      ? 'Loading deliveries…'
                      : incidentDeliveries[incident.id]
                        ? 'Refresh deliveries'
                        : 'View deliveries'}
                  </button>
                  {incidentDeliveries[incident.id] &&
                    (incidentDeliveries[incident.id].length ? (
                      <ul className="mt-2 space-y-1 text-xs">
                        {incidentDeliveries[incident.id].map((delivery) => (
                          <li
                            key={delivery.id}
                            className="rounded-lg bg-primary-soft/40 px-2 py-1"
                          >
                            <span className="font-bold capitalize">
                              {delivery.deliveryState}
                            </span>{' '}
                            · {delivery.channel} · {delivery.provider || 'local'}{' '}
                            · {formatTimestamp(delivery.createdAt)}
                            {delivery.payload?.title && (
                              <span className="block text-ink-soft">
                                {delivery.payload.title}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-xs text-ink-soft">
                        No notification deliveries for this incident.
                      </p>
                    ))}
                </div>

                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-ink-soft">
                    Link more reports
                  </p>
                  <div className="mt-1 max-h-40 space-y-1 overflow-auto text-xs">
                    {recentReports
                      .filter((report) => !alreadyLinked.has(report.id))
                      .map((report) => (
                        <label
                          key={report.id}
                          className="flex items-start gap-2"
                        >
                          <input
                            type="checkbox"
                            className="mt-0.5"
                            checked={(linkSelections[incident.id] || []).includes(
                              report.id,
                            )}
                            onChange={() =>
                              toggleLink(incident.id, report.id)
                            }
                          />
                          <span>
                            <span className="font-bold capitalize">
                              {report.category}
                            </span>{' '}
                            | {report.description?.slice(0, 100)}
                          </span>
                        </label>
                      ))}
                  </div>
                  <button
                    type="button"
                    className="btn-outline mt-2"
                    disabled={busy}
                    onClick={() => linkReports(incident)}
                  >
                    Link selected reports
                  </button>
                </div>
              </article>
            );
          })
        ) : (
          <p className="py-6 text-center text-sm text-ink-soft">
            No incident groups yet. Create the first group above.
          </p>
        )}
      </div>

      <div className={`${panel} space-y-3`}>
        <div>
          <h2 className="text-xl font-bold">Pending appeals</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Residents can appeal a moderation decision on their own report.
            Record a reason before approving or rejecting.
          </p>
        </div>
        {appeals.length ? (
          appeals.map((action) => (
            <article
              key={action.id}
              className="space-y-2 rounded-2xl border border-ink/10 p-4 text-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold capitalize">
                  {action.action}
                  {action.newState || action.metadata?.newState
                    ? ` → ${action.newState || action.metadata.newState}`
                    : ''}
                </p>
                <span className="text-xs text-ink-soft">
                  {formatTimestamp(action.timestamp)}
                </span>
              </div>
              <p className="text-xs text-ink-soft">
                Report {shortId(action.targetId)}
              </p>
              {action.metadata?.appeal?.reason && (
                <p className="rounded-lg bg-primary-soft/50 p-2 text-xs">
                  Appeal: {action.metadata.appeal.reason}
                </p>
              )}
              {action.reason && (
                <p className="text-xs text-ink-soft">
                  Decision reason: {action.reason}
                </p>
              )}
              <label className="block text-xs font-bold">
                Review reason
                <textarea
                  className={`${field} mt-1`}
                  minLength={10}
                  maxLength={1000}
                  value={appealReasons[action.id] || ''}
                  onChange={(event) =>
                    setAppealReason(action.id, event.target.value)
                  }
                  placeholder="At least 10 characters"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={
                    busy || (appealReasons[action.id] || '').trim().length < 10
                  }
                  onClick={() => reviewAppeal(action, 'approved')}
                >
                  Approve appeal
                </button>
                <button
                  type="button"
                  className="btn-outline"
                  disabled={
                    busy || (appealReasons[action.id] || '').trim().length < 10
                  }
                  onClick={() => reviewAppeal(action, 'rejected')}
                >
                  Reject appeal
                </button>
              </div>
            </article>
          ))
        ) : (
          <p className="py-4 text-center text-sm text-ink-soft">
            No pending appeals.
          </p>
        )}
      </div>
    </div>
  );
}
