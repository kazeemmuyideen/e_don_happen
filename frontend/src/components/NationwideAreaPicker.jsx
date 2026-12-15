import { useEffect, useState } from 'react';
import { fetchLgas, fetchStates, toNationalArea } from '../lib/geography.js';

const field =
  'w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary';

const DEFAULT_STATE_CODE = '24';

export default function NationwideAreaPicker({
  value = [],
  onChange,
  max = 3,
  label = 'State and LGA',
}) {
  const [states, setStates] = useState([]);
  const [stateCode, setStateCode] = useState(value[0]?.stateCode || DEFAULT_STATE_CODE);
  const [lgas, setLgas] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchStates()
      .then((data) => {
        if (active) {
          setStates(data);
          setError('');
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
  }, []);

  useEffect(() => {
    if (!stateCode && value[0]?.stateCode) setStateCode(value[0].stateCode);
  }, [stateCode, value]);

  useEffect(() => {
    if (!stateCode) {
      setLgas([]);
      return undefined;
    }
    let active = true;
    setLoading(true);
    fetchLgas(stateCode)
      .then((data) => {
        if (active) {
          setLgas(data);
          setError('');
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
  }, [stateCode]);

  const state = states.find((item) => item.code === stateCode);
  const atMax = value.length >= max;
  const filtered = lgas.filter((lga) =>
    lga.name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  function toggle(lga) {
    if (value.some((item) => item.lgaId === lga.id)) {
      const next = value.filter((item) => item.lgaId !== lga.id);
      if (next.length) onChange(next);
      return;
    }
    if (!atMax) onChange([...value, toNationalArea(lga, state)]);
  }

  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label className="block text-xs font-bold">
          {label}
          <select
            aria-label="State"
            className={`${field} mt-2`}
            value={stateCode}
            onChange={(event) => {
              setStateCode(event.target.value);
              setQuery('');
            }}
          >
            <option value="">Select a state</option>
            {states.map((item) => (
              <option key={item.code} value={item.code}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <span
          className={`shrink-0 text-xs font-semibold ${
            atMax ? 'text-primary-dark' : 'text-ink-soft'
          }`}
        >
          {value.length}/{max}
        </span>
      </div>

      {stateCode && (
        <div className="mt-2">
          <input
            type="search"
            className={field}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Search LGAs in ${state?.name || 'this state'}…`}
          />
          <div
            role="group"
            aria-label={label}
            className="mt-2 flex max-h-44 flex-wrap gap-2 overflow-y-auto"
          >
            {filtered.map((lga) => {
              const selected = value.some((item) => item.lgaId === lga.id);
              const disabled = !selected && atMax;
              return (
                <button
                  key={lga.id}
                  type="button"
                  aria-pressed={selected}
                  disabled={disabled}
                  onClick={() => toggle(lga)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40 ${
                    selected
                      ? 'border-primary bg-primary text-white'
                      : 'border-ink/15 bg-white text-ink hover:bg-primary-soft'
                  }`}
                >
                  {lga.name}
                </button>
              );
            })}
          </div>
          {!loading && !filtered.length && !error && (
            <p className="mt-2 text-xs text-ink-soft">
              No LGA matches “{query}”.
            </p>
          )}
        </div>
      )}

      {loading && <p className="mt-2 text-xs text-ink-soft">Loading geography…</p>}
      {error && (
        <p role="alert" className="mt-2 text-xs font-medium text-red-600">
          {error}
        </p>
      )}

      {value.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {value.map((area) => (
            <span
              key={area.lgaId}
              className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary-soft py-1 pr-1.5 pl-3 text-xs font-semibold text-ink"
            >
              {area.lgaName}
              {area.stateName ? `, ${area.stateName}` : ''}
              <button
                type="button"
                onClick={() =>
                  onChange(value.filter((item) => item.lgaId !== area.lgaId))
                }
                aria-label={`Remove ${area.lgaName}`}
                className="grid size-5 place-items-center rounded-full text-ink-soft transition hover:bg-ink/10 hover:text-ink"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="size-3"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                >
                  <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
                </svg>
              </button>
            </span>
          ))}
        </div>
      )}
      <p className="mt-2 text-[11px] text-ink-soft">
        Choose up to {max} LGAs. The first one is your main area.
      </p>
    </div>
  );
}
