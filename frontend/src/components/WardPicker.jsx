import { useEffect, useState } from 'react';
import { fetchWards } from '../lib/geography.js';
import { useT } from '../i18n/index.jsx';

const field =
  'w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary';

export default function WardPicker({ lgaId, value, onChange }) {
  const t = useT();
  const [wards, setWards] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!lgaId) {
      setWards([]);
      onChange?.('');
      return undefined;
    }
    let active = true;
    setLoading(true);
    setError('');
    fetchWards(lgaId)
      .then((data) => {
        if (active) {
          setWards(data);
          if (!data.some((ward) => ward.id === value)) onChange?.('');
        }
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lgaId]);

  if (!lgaId) return null;

  return (
    <label className="block text-sm font-bold">
      {t('ward.title')}
      <span className="ml-1 font-normal text-ink-soft">{t('ward.optional')}</span>
      <select
        className={`${field} mt-2`}
        value={value || ''}
        disabled={loading || Boolean(error)}
        onChange={(event) => onChange?.(event.target.value)}
      >
        <option value="">
          {loading ? '…' : t('ward.none')}
        </option>
        {wards.map((ward) => (
          <option key={ward.id} value={ward.id}>
            {ward.name}
          </option>
        ))}
      </select>
      {error && (
        <span role="alert" className="mt-1 block text-xs font-normal text-red-700">
          {error}
        </span>
      )}
    </label>
  );
}
