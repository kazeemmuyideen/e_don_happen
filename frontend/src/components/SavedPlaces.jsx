import { useState } from 'react';
import { useT } from '../i18n/index.jsx';

const TARGETS = [
  ['feed', 'Feed'],
  ['report', 'Report'],
  ['notifications', 'Alerts'],
];

const QUICK_LABEL_KEYS = ['', 'place.home', 'place.work', 'place.school'];

export default function SavedPlaces({
  places = [],
  currents = {},
  onSave,
  onRemove,
  onApply,
  onLabel,
}) {
  const t = useT();
  const [source, setSource] = useState('feed');
  const [label, setLabel] = useState('');
  const current = currents[source];

  return (
    <section
      aria-labelledby="saved-places-heading"
      className="rounded-3xl border border-ink/10 bg-white p-5 shadow-sm"
    >
      <h2 id="saved-places-heading" className="font-bold">
        {t('place.savedTitle')}
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-ink-soft">
        Keep a short list of postcodes you check often. Apply one to the feed,
        a new report, or your notification preferences.
      </p>
      <div className="mt-3 space-y-2 rounded-xl border border-ink/10 p-3">
        <label htmlFor="saved-place-source" className="text-xs font-bold">
          Save location from
        </label>
        <select
          id="saved-place-source"
          className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary"
          value={source}
          onChange={(event) => setSource(event.target.value)}
        >
          {TARGETS.map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <label htmlFor="saved-place-label" className="mt-2 block text-xs font-bold">
          Name it (optional)
        </label>
        <select
          id="saved-place-label"
          className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary"
          value={label}
          onChange={(event) => setLabel(event.target.value)}
        >
          {QUICK_LABEL_KEYS.map((option) => (
            <option key={option || 'none'} value={option}>
              {option ? t(option) : 'No name'}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn-outline mt-2 w-full"
          disabled={!current?.postcode}
          onClick={() => onSave(source, { ...current, label })}
        >
          {current?.postcode ? `Save ${current.display}` : 'Resolve a postcode first'}
        </button>
      </div>
      {places.length ? (
        <ul className="mt-3 space-y-2">
          {places.map((place) => (
            <li key={place.id} className="rounded-xl border border-ink/10 p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2">
                    {place.label && (
                      <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-primary-dark">
                        {place.label}
                      </span>
                    )}
                    <span className="font-mono text-sm font-bold">{place.display}</span>
                  </p>
                  <p className="mt-1 text-xs text-ink-soft">
                    {[place.locality, place.lga, place.state]
                      .filter(Boolean)
                      .join(', ') || place.area || 'Saved postcode'}
                  </p>
                </div>
                <button
                  type="button"
                  className="shrink-0 text-xs font-bold text-red-700 underline"
                  aria-label={`Remove ${place.display} from saved places`}
                  onClick={() => onRemove(place.id)}
                >
                  Remove
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {TARGETS.map(([key, targetLabel]) => (
                  <button
                    key={key}
                    type="button"
                    className="rounded-full border border-ink/15 px-2.5 py-1 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label={`Apply ${place.display} to ${targetLabel.toLowerCase()} postcode finder`}
                    onClick={() => onApply(key, place)}
                  >
                    Apply to {targetLabel.toLowerCase()}
                  </button>
                ))}
                {onLabel && (
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-soft">
                    Name
                    <select
                      aria-label={`Name for ${place.display}`}
                      className="rounded-full border border-ink/15 bg-white px-2 py-1 text-xs"
                      value={place.label || ''}
                      onChange={(event) => onLabel(place.id, event.target.value)}
                    >
                      {QUICK_LABEL_KEYS.map((option) => (
                        <option key={option || 'none'} value={option}>
                          {option ? t(option) : 'None'}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-xs text-ink-soft">
          No saved places yet. Resolve a postcode and save it here.
        </p>
      )}
    </section>
  );
}
