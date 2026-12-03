import { useState } from 'react';
import { api, clearSession } from '../lib/api.js';
import { disablePush } from '../lib/push.js';

const field =
  'w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary';

function downloadJson(payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `signal-account-export-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export default function AccountDataPanel({
  onNotice,
  onError,
  onDeleted,
}) {
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmation, setConfirmation] = useState('');

  async function run(work) {
    setBusy(true);
    onError?.(null);
    try {
      return await work();
    } catch (error) {
      onError?.(error);
      return null;
    } finally {
      setBusy(false);
    }
  }

  function exportData() {
    return run(async () => {
      const payload = await api('/auth/account/export');
      downloadJson(payload);
      onNotice?.('Your account export was downloaded.');
    });
  }

  function deleteAccount() {
    if (confirmation !== 'DELETE') return;
    return run(async () => {
      await api('/auth/account', {
        method: 'DELETE',
        body: { confirmation: 'DELETE' },
      });
      await disablePush().catch(() => {});
      clearSession();
      onDeleted?.();
    });
  }

  return (
    <section
      aria-labelledby="account-data-heading"
      className="rounded-2xl border border-ink/10 p-4"
    >
      <h3 id="account-data-heading" className="font-bold">
        Account and data
      </h3>
      <p className="mt-2 text-xs leading-relaxed text-ink-soft">
        Download a copy of your profile, reports, votes and notification data.
        Deleting your account is permanent: community reports stay available
        with your identity removed, while private notification and location data
        is erased.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-outline"
          disabled={busy}
          onClick={exportData}
        >
          {busy ? 'Working…' : 'Download my data'}
        </button>
        <button
          type="button"
          className="rounded-full border border-red-300 px-4 py-2 text-sm font-bold text-red-700 hover:bg-red-50"
          disabled={busy}
          aria-expanded={confirming}
          onClick={() => {
            setConfirming((value) => !value);
            setConfirmation('');
          }}
        >
          Delete my account
        </button>
      </div>
      {confirming && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3">
          <label className="block text-sm font-bold text-red-800">
            Type DELETE to confirm
            <input
              className={`${field} mt-2`}
              value={confirmation}
              autoComplete="off"
              onChange={(event) => setConfirmation(event.target.value)}
            />
          </label>
          <p className="mt-2 text-xs text-red-700">
            This cannot be undone. You will be signed out immediately.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-full bg-red-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
              disabled={busy || confirmation !== 'DELETE'}
              onClick={deleteAccount}
            >
              {busy ? 'Deleting…' : 'Permanently delete'}
            </button>
            <button
              type="button"
              className="btn-ghost"
              disabled={busy}
              onClick={() => {
                setConfirming(false);
                setConfirmation('');
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
