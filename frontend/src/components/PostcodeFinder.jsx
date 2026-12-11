import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import {
  POSTCODE_INPUT_PATTERN,
  normalizePostcodeInput,
  parseMapLink,
  postcodeFromLookup,
  postcodeFromReverse,
} from '../lib/postcode.js';

const field =
  'w-full rounded-xl border border-ink/20 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary';
const tab = (active) =>
  `rounded-full px-3 py-1.5 text-xs font-bold ${
    active ? 'bg-ink text-white' : 'bg-white text-ink'
  }`;

export default function PostcodeFinder({
  value = null,
  onChange,
  label = 'Find with NIPOST postcode',
  compact = false,
}) {
  const [mode, setMode] = useState('postcode');
  const [query, setQuery] = useState('');
  const [mapLink, setMapLink] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [configured, setConfigured] = useState(null);

  useEffect(() => {
    let active = true;
    api('/postcode/status', { retryDelay: 100 })
      .then((data) => {
        if (active) setConfigured(Boolean(data?.configured));
      })
      .catch(() => {
        if (active) setConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (mode !== 'postcode' || query.trim().length < 2) {
      setSuggestions([]);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await api(
          `/postcode/autocomplete?q=${encodeURIComponent(query.trim())}`,
          { signal: controller.signal, retryDelay: 150 },
        );
        setSuggestions(Array.isArray(data?.suggestions) ? data.suggestions : []);
      } catch {
        setSuggestions([]);
      }
    }, 280);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [mode, query]);

  async function resolveCoordinates(latitude, longitude) {
    const data = await api(
      `/postcode/reverse?lat=${encodeURIComponent(latitude)}&lng=${encodeURIComponent(longitude)}&maxDistanceM=250`,
      { retryDelay: 150 },
    );
    if (!data?.found || !data?.unit?.postcode)
      throw new Error('No assigned postcode found within 250 m of that point.');
    const resolved = postcodeFromReverse(data);
    if (!resolved) throw new Error('NIPOST returned a postcode this app could not read.');
    onChange(resolved);
  }

  async function findFromLocation() {
    if (!navigator.geolocation) {
      setError('This browser cannot share a location. Use a map link or postcode instead.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const position = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10000,
        });
      });
      await resolveCoordinates(
        position.coords.latitude,
        position.coords.longitude,
      );
    } catch (err) {
      setError(err?.message || 'Could not resolve your current location.');
    } finally {
      setBusy(false);
    }
  }

  async function findFromLink(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const point = parseMapLink(mapLink);
      if (!point)
        throw new Error('Paste a Google Maps place/share link or a "latitude, longitude" pair.');
      await resolveCoordinates(point.latitude, point.longitude);
    } catch (err) {
      setError(err?.message || 'Could not read that map link.');
    } finally {
      setBusy(false);
    }
  }

  async function findFromPostcode(event) {
    event?.preventDefault();
    const compact = normalizePostcodeInput(query);
    if (!compact) {
      setError('Enter a complete five-segment NIPOST postcode.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const data = await api(
        `/postcode/lookup?code=${compact}&level=${configured === false ? 1 : 2}`,
        { retryDelay: 150 },
      );
      const resolved = postcodeFromLookup(data, compact);
      if (!resolved || data?.valid === false)
        throw new Error('That postcode is not assigned to a building.');
      onChange(resolved);
      setSuggestions([]);
    } catch (err) {
      setError(err?.message || 'Could not verify that postcode.');
    } finally {
      setBusy(false);
    }
  }

  function chooseSuggestion(suggestion) {
    const code = String(suggestion?.code || '').trim();
    if (!code) return;
    const compact = normalizePostcodeInput(query);
    setQuery(compact ? compact : `${query.trim()} ${code}`.trim());
    setSuggestions([]);
  }

  if (value) {
    return (
      <div className="rounded-2xl border border-primary bg-primary-soft p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-primary-dark">
              {label}
            </p>
            <p className="mt-2 font-mono text-lg font-bold">{value.display}</p>
            <p className="mt-1 text-sm text-ink-soft">
              {[value.locality, value.lga, value.state].filter(Boolean).join(', ') ||
                `Area ${value.area}`}
            </p>
            {value.address && (
              <p className="mt-1 text-xs text-ink-soft">{value.address}</p>
            )}
            {value.latitude && value.longitude && (
              <p className="mt-1 text-xs text-ink-soft">
                Resolved point: {Number(value.latitude).toFixed(4)},{' '}
                {Number(value.longitude).toFixed(4)}
              </p>
            )}
            <p className="mt-2 text-xs text-ink-soft">
              Public reports show {value.area}, not the building-level code.
            </p>
          </div>
          <button
            type="button"
            className="rounded-full border border-primary bg-white px-3 py-1.5 text-xs font-bold"
            onClick={() => onChange(null)}
          >
            Change
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4 rounded-2xl border border-ink/10 bg-white p-4'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-bold">{label}</p>
        <p className="text-xs text-ink-soft">
          {configured === null
            ? 'Checking postcode service…'
            : configured
              ? 'Postcode lookup available'
              : 'Postcode lookup unavailable'}
        </p>
      </div>
      {!compact && (
        <p className="text-xs leading-relaxed text-ink-soft">
          Find an assigned postcode by building, current location, or Google Maps
          link. If you do not know it, choose your state and LGA instead.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {[
          ['postcode', 'Enter postcode'],
          ['location', 'Use my location'],
          ['link', 'Use map link'],
        ].map(([key, title]) => (
          <button
            key={key}
            type="button"
            className={tab(mode === key)}
            onClick={() => {
              setMode(key);
              setError('');
              setSuggestions([]);
            }}
          >
            {title}
          </button>
        ))}
      </div>

      {mode === 'postcode' && (
        <div className="relative space-y-2">
          <input
            className={`${field} font-mono uppercase`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void findFromPostcode(event);
            }}
            placeholder="EK 01 A03 FK 01"
            pattern={POSTCODE_INPUT_PATTERN}
            title="Five-segment NIPOST postcode"
            aria-label="NIPOST postcode"
          />
          {suggestions.length > 0 && (
            <ul className="z-10 max-h-52 overflow-auto rounded-xl border border-ink/15 bg-white shadow-lg">
              {suggestions.map((suggestion, index) => (
                <li key={`${suggestion.code}-${index}`}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-primary-soft"
                    onClick={() => chooseSuggestion(suggestion)}
                  >
                    <span>{suggestion.label}</span>
                    <span className="font-mono text-xs text-ink-soft">
                      {suggestion.code}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            className="btn-outline"
            disabled={busy}
            onClick={() => void findFromPostcode()}
          >
            {busy ? 'Finding…' : 'Find postcode'}
          </button>
        </div>
      )}

      {mode === 'location' && (
        <div className="space-y-2">
          <button
            type="button"
            className="btn-outline"
            disabled={busy}
            onClick={findFromLocation}
          >
            {busy ? 'Locating…' : 'Use my current location'}
          </button>
          <p className="text-xs text-ink-soft">
            Finds the assigned building postcode nearest to you, within 250 m.
          </p>
        </div>
      )}

      {mode === 'link' && (
        <div className="space-y-2">
          <input
            className={field}
            value={mapLink}
            onChange={(e) => setMapLink(e.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void findFromLink(event);
            }}
            placeholder="Paste a Google Maps link, or 9.0579, 7.4951"
            aria-label="Google Maps link"
          />
          <button
            type="button"
            className="btn-outline"
            disabled={busy}
            onClick={() => void findFromLink({ preventDefault() {} })}
          >
            {busy ? 'Resolving…' : 'Resolve map link'}
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
