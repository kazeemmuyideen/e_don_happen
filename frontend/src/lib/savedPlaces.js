const KEY = 'signal:saved-places';
const MAX_PLACES = 8;
const LEGACY_LABELS = {
  Home: 'place.home',
  Work: 'place.work',
  School: 'place.school',
};

function placeId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `place-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function listSavedPlaces() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(data)) return [];
    return data
      .filter((place) => place && place.postcode)
      .slice(0, MAX_PLACES)
      .map((place) => {
        const label = LEGACY_LABELS[place.label] || place.label;
        return label ? { ...place, label } : place;
      });
  } catch {
    return [];
  }
}

export function saveSavedPlace(place) {
  const postcode = String(place?.postcode || '').trim();
  if (!postcode) throw new Error('Resolve a postcode before saving it.');
  const record = {
    id: placeId(),
    postcode,
    display: place.display || postcode,
    label: place.label || '',
    area: place.area || '',
    lga: place.lga || '',
    locality: place.locality || '',
    state: place.state || '',
    latitude: place.latitude ?? null,
    longitude: place.longitude ?? null,
    savedAt: new Date().toISOString(),
  };
  const next = [record, ...listSavedPlaces().filter((item) => item.postcode !== postcode)]
    .slice(0, MAX_PLACES);
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

export function labelSavedPlace(id, label) {
  const next = listSavedPlaces().map((place) =>
    place.id === id ? { ...place, label: String(label || '').slice(0, 24) } : place,
  );
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

export function removeSavedPlace(id) {
  const next = listSavedPlaces().filter((place) => place.id !== id);
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}
