export default function DraftQueuePanel({ drafts = [], onRetry, onDiscard, busy }) {
  if (!drafts.length) return null;

  return (
    <section
      role="status"
      className="rounded-2xl border border-amber-200 bg-amber-50 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-amber-900">
          Reports waiting to send ({drafts.length})
        </h3>
        <button
          type="button"
          className="text-xs font-bold text-amber-900 underline disabled:opacity-40"
          disabled={busy}
          onClick={onRetry}
        >
          Retry now
        </button>
      </div>
      <ul className="mt-3 space-y-2">
        {drafts.map((draft) => (
          <li
            key={draft.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-3 text-xs"
          >
            <div className="min-w-0">
              <p className="font-bold capitalize">{draft.body?.category || 'report'}</p>
              <p className="mt-1 truncate text-ink-soft">
                {draft.body?.description || 'Queued report'}
              </p>
              <p className="mt-1 text-ink-soft">
                {draft.status}
                {draft.attempts ? ` • ${draft.attempts} attempt(s)` : ''}
                {draft.error ? ` • ${draft.error}` : ''}
              </p>
            </div>
            <button
              type="button"
              className="shrink-0 font-bold text-red-700 underline disabled:opacity-40"
              disabled={busy}
              onClick={() => onDiscard(draft.id)}
            >
              Discard
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
