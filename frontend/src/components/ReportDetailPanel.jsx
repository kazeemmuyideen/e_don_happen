import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { formatTimestamp } from '../lib/format.js';
import { formatPostcodeArea } from '../lib/postcode.js';
import { shareReport } from '../lib/share.js';
import { STATUS_HELP } from '../data/areas.js';
import ReasonTemplates from './ReasonTemplates.jsx';
import StatusBadge from './StatusBadge.jsx';

const field =
  'w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary';
const panel = 'rounded-3xl border border-ink/10 bg-white p-5 shadow-sm';

function Detail({ label, children }) {
  return (
    <div className="rounded-xl bg-primary-soft/60 p-3">
      <dt className="text-xs font-bold uppercase tracking-wider text-ink-soft">
        {label}
      </dt>
      <dd className="mt-1 text-sm font-semibold">{children || '—'}</dd>
    </div>
  );
}

function evidenceSummary(assets) {
  if (!Array.isArray(assets)) return null;
  return {
    total: assets.length,
    approved: assets.filter((item) => item.moderationState === 'approved').length,
    awaiting: assets.filter((item) => item.moderationState !== 'approved').length,
    clean: assets.filter((item) => item.scanState === 'clean').length,
  };
}

export default function ReportDetailPanel({
  report,
  profile,
  moderator,
  busy = false,
  loading = false,
  error,
  onRetry,
  onClose,
  onModerate,
  onSubscribe,
  children,
}) {
  const [evidence, setEvidence] = useState(null);
  const [audit, setAudit] = useState(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [pending, setPending] = useState(null);
  const [shareMessage, setShareMessage] = useState('');

  const load = useCallback(async () => {
    const [assets, history] = await Promise.all([
      api(`/reports/${report.id}/evidence`)
        .then((data) => (Array.isArray(data) ? data : []))
        .catch(() => null),
      moderator
        ? api(`/moderation/audit/${report.id}`)
            .then((data) => (Array.isArray(data) ? data : []))
            .catch(() => null)
        : Promise.resolve([]),
    ]);
    setEvidence(assets);
    setAudit(history);
  }, [moderator, report.id]);

  useEffect(() => {
    let active = true;
    setEvidence(null);
    setAudit(null);
    load().catch(() => {
      if (active) {
        setEvidence(null);
        setAudit(null);
      }
    });
    return () => {
      active = false;
    };
  }, [load]);

  const summary = evidenceSummary(evidence);

  async function moderate(newState) {
    const trimmed = reason.trim();
    if (trimmed.length < 10) {
      setReasonError('Enter a reason of at least 10 characters.');
      return;
    }
    setReasonError('');
    setPending(newState);
    try {
      await onModerate(newState, trimmed);
      setReason('');
    } catch {
      setReasonError('That action could not be saved. Try again.');
    } finally {
      setPending(null);
    }
  }

  async function handleShare() {
    try {
      const result = await shareReport(report);
      setShareMessage(
        result === 'copied'
          ? 'Report link copied.'
          : result === 'shared'
            ? 'Report shared.'
            : '',
      );
    } catch (error) {
      setShareMessage(
        error instanceof Error ? error.message : 'Could not share this report.',
      );
    }
  }

  function canMark(newState) {
    if (busy || pending || !moderator || report.reporterId === profile?.id)
      return false;
    if (newState === report.state) return false;
    if (
      newState === 'resolved' &&
      !['verified', 'corroborated', 'stale'].includes(report.state)
    )
      return false;
    return true;
  }

  return (
    <section
      aria-labelledby="report-detail-heading"
      className="space-y-3 rounded-3xl border-2 border-primary p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-2">
        <h2 id="report-detail-heading" className="font-bold">
          Report detail
        </h2>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => void handleShare()}
            disabled={busy}
            className="text-sm font-semibold underline disabled:opacity-50"
          >
            Share report
          </button>
          <button type="button" onClick={onClose} className="text-sm underline">
            Close detail
          </button>
        </div>
      </div>
      {shareMessage && (
        <p
          role="status"
          aria-live="polite"
          className="px-2 text-xs font-semibold text-primary-dark"
        >
          {shareMessage}
        </p>
      )}
      {loading && (
        <p role="status" className="px-3 text-xs text-ink-soft">
          Updating report…
        </p>
      )}
      {error && (
        <div
          role="alert"
          className="mx-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <span>{error instanceof Error ? error.message : String(error)}</span>
          {onRetry && (
            <button
              type="button"
              className="rounded-full border border-red-300 px-3 py-1.5 text-xs font-bold hover:bg-red-100"
              onClick={onRetry}
            >
              Retry
            </button>
          )}
        </div>
      )}
      <dl className="grid gap-2 px-2 sm:grid-cols-2 lg:grid-cols-3">
        <Detail label="Status">
          <StatusBadge state={report.state} />
        </Detail>
        <Detail label="Category">
          <span className="capitalize">{report.category || 'other'}</span>
        </Detail>
        <Detail label="Area">
          {report.areaName || report.metadata?.areaName || 'Nigeria'}
        </Detail>
        <Detail label="Postcode area">
          {report.postcodeArea ||
            formatPostcodeArea(report.postcode) ||
            'Not assigned'}
        </Detail>
        <Detail label="Observed at">{formatTimestamp(report.observedAt)}</Detail>
        <Detail label="Submitted at">{formatTimestamp(report.submittedAt)}</Detail>
        <Detail label="Firsthand confirmations">
          {report.confirmationsCount || 0}
        </Detail>
        <Detail label="Disputes">{report.disputesCount || 0}</Detail>
        <Detail label="Location precision">
          {report.locationPrecision || 'approximate'}
        </Detail>
      </dl>
      <p className="px-3 text-xs text-ink-soft">
        Approximate location | {report.coordinates?.coordinates?.join(', ')}.
        Exact coordinates and private contact details are hidden from the public
        feed.
      </p>
      {STATUS_HELP[report.state] && (
        <p className="px-3 text-xs text-ink-soft">{STATUS_HELP[report.state]}</p>
      )}
      {onSubscribe && report.category && report.coordinates?.coordinates && (
        <div className="mx-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary-soft p-3">
          <div>
            <p className="text-sm font-semibold capitalize">
              Get {report.category} alerts around {report.areaName || 'this area'}
            </p>
            <p className="mt-1 text-xs text-ink-soft">
              A 5 km radius based on this report. You can adjust it later in
              Preferences.
            </p>
          </div>
          <button
            type="button"
            className="btn-outline bg-white"
            disabled={busy}
            onClick={() => onSubscribe(report)}
          >
            Alert me
          </button>
        </div>
      )}
      {children}
      <div className={`${panel} space-y-2`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold">Evidence summary</h3>
          <button
            type="button"
            className="text-xs font-bold underline"
            disabled={busy}
            onClick={() => void load()}
          >
            Refresh summary
          </button>
        </div>
        {summary ? (
          <p className="text-sm text-ink-soft">
            {summary.total} item{summary.total === 1 ? '' : 's'} visible |{' '}
            {summary.approved} approved | {summary.awaiting} awaiting review |{' '}
            {summary.clean} cleared by scanning. Open the photo evidence panel
            below for details and moderation.
          </p>
        ) : (
          <p className="text-sm text-ink-soft">
            Evidence details are not available right now.
          </p>
        )}
      </div>
      {moderator && (
        <div className={`${panel} space-y-2`}>
          <h3 className="font-bold">Audit and history</h3>
          {audit === null ? (
            <p className="text-sm text-ink-soft">
              Audit history is not available for this report.
            </p>
          ) : audit.length ? (
            <ol className="space-y-3">
              {audit.slice(0, 8).map((entry) => (
                <li
                  key={entry.id}
                  className="rounded-xl border border-ink/10 px-3 py-2 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold capitalize">
                      {entry.action}
                      {entry.newState ? ` → ${entry.newState}` : ''}
                    </span>
                    <span className="text-xs text-ink-soft">
                      {formatTimestamp(entry.timestamp)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-ink-soft">{entry.reason}</p>
                  {entry.appealStatus && entry.appealStatus !== 'none' && (
                    <p className="mt-1 text-xs font-bold capitalize">
                      Appeal: {entry.appealStatus}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-ink-soft">
              No moderation actions have been recorded for this report.
            </p>
          )}
        </div>
      )}
      {moderator && report.reporterId !== profile?.id && (
        <div className={`${panel} space-y-3`}>
          <h3 className="font-bold">Review decision</h3>
          <label className="block text-sm font-bold">
            Moderation reason
            <textarea
              className={`${field} mt-2`}
              minLength={10}
              maxLength={1000}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                setReasonError('');
              }}
              placeholder="Explain what you reviewed (at least 10 characters)"
              aria-invalid={Boolean(reasonError)}
              aria-describedby={reasonError ? 'report-reason-error' : undefined}
            />
            {reasonError && (
              <span
                id="report-reason-error"
                role="alert"
                className="mt-1 block text-xs font-normal text-red-700"
              >
                {reasonError}
              </span>
            )}
          </label>
          <ReasonTemplates
            state="all"
            onSelect={(text) => {
              setReason(text);
              setReasonError('');
            }}
            disabled={busy || Boolean(pending)}
          />
          <div className="flex flex-wrap gap-2">
            {['verified', 'resolved', 'removed'].map((state) => (
              <button
                key={state}
                type="button"
                className="btn-outline capitalize"
                disabled={!canMark(state)}
                onClick={() => moderate(state)}
              >
                {pending === state ? 'Saving…' : `Mark ${state}`}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
