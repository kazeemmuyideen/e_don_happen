import { useState } from 'react';
import { api } from '../lib/api.js';
import { useT } from '../i18n/index.jsx';
import { CATEGORIES } from '../data/areas.js';

const field =
  'w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary';

function toLocalInput(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function ReportOwnerActions({ report, onUpdated, className = '' }) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    description: report.description || '',
    category: report.category || 'other',
    observedAt: toLocalInput(report.observedAt),
  });

  const editable = report.state === 'unverified';
  const withdrawn = report.state === 'removed';

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const body = {
        description: form.description.trim(),
        category: form.category,
      };
      if (form.observedAt)
        body.observedAt = new Date(form.observedAt).toISOString();
      const updated = await api(`/reports/${report.id}`, {
        method: 'PUT',
        body,
      });
      setEditing(false);
      setMessage(t('owner.saved'));
      onUpdated?.(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function withdraw() {
    if (!window.confirm(t('owner.withdrawConfirm'))) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api(`/reports/${report.id}`, { method: 'DELETE' });
      setMessage(t('owner.withdrawn'));
      onUpdated?.({ ...report, state: 'removed' });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (withdrawn) return null;

  return (
    <div className={`mt-3 rounded-xl border border-ink/10 bg-white p-3 ${className}`}>
      <div className="flex flex-wrap items-center gap-2">
        {editable && (
          <button
            type="button"
            className="rounded-full border border-ink/15 px-3 py-1.5 text-xs font-bold disabled:opacity-40"
            disabled={busy}
            onClick={() => {
              setEditing((value) => !value);
              setMessage('');
              setError('');
            }}
          >
            {editing ? t('action.cancel') : t('action.edit')}
          </button>
        )}
        <button
          type="button"
          className="rounded-full border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700 disabled:opacity-40"
          disabled={busy}
          onClick={() => void withdraw()}
        >
          {t('action.withdraw')}
        </button>
        {!editable && (
          <span className="text-xs text-ink-soft">{t('owner.notEditable')}</span>
        )}
        {editable && !editing && (
          <span className="text-xs text-ink-soft">{t('owner.editable')}</span>
        )}
      </div>
      {message && (
        <p role="status" className="mt-2 text-xs font-semibold text-primary-dark">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-xs font-semibold text-red-700">
          {error}
        </p>
      )}
      {editing && (
        <form className="mt-3 space-y-3" onSubmit={save}>
          <p className="text-xs font-semibold text-ink-soft">{t('owner.editHint')}</p>
          <label className="block text-xs font-bold">
            {t('owner.description')}
            <textarea
              className={`${field} mt-1`}
              required
              minLength={10}
              maxLength={1500}
              rows={3}
              value={form.description}
              onChange={(event) =>
                setForm({ ...form, description: event.target.value })
              }
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-bold">
              Category
              <select
                className={`${field} mt-1`}
                value={form.category}
                onChange={(event) =>
                  setForm({ ...form, category: event.target.value })
                }
              >
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-bold">
              {t('owner.observedAt')}
              <input
                className={`${field} mt-1`}
                type="datetime-local"
                value={form.observedAt}
                onChange={(event) =>
                  setForm({ ...form, observedAt: event.target.value })
                }
              />
            </label>
          </div>
          <div className="flex gap-2">
            <button type="submit" className="btn-primary text-sm" disabled={busy}>
              {busy ? '…' : t('action.save')}
            </button>
            <button
              type="button"
              className="btn-outline text-sm"
              disabled={busy}
              onClick={() => setEditing(false)}
            >
              {t('action.cancel')}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
