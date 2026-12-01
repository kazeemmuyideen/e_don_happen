import { useEffect, useState } from 'react';

export default function ConnectionStatus({ drafts = [], busy = false, onRetry }) {
  const [online, setOnline] = useState(
    () => typeof navigator === 'undefined' || navigator.onLine !== false,
  );
  const [offlineReady, setOfflineReady] = useState(false);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    if (navigator.serviceWorker?.ready)
      navigator.serviceWorker.ready
        .then(() => setOfflineReady(true))
        .catch(() => setOfflineReady(false));
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const queued = drafts.length;
  const label = [
    online ? 'Online' : 'Offline',
    offlineReady ? 'offline ready' : null,
    queued ? `${queued} queued` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-2 rounded-full border border-ink/10 bg-white px-3 py-2 text-xs font-bold"
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 rounded-full ${online ? 'bg-primary-dark' : 'bg-amber-500'}`}
      />
      <span>{label}</span>
      {queued > 0 && (
        <button
          type="button"
          className="underline disabled:opacity-40"
          disabled={busy || !online}
          aria-label="Retry sending queued reports"
          onClick={onRetry}
        >
          Retry
        </button>
      )}
    </div>
  );
}
