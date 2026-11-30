export const POSTCODE_INPUT_PATTERN =
  '[A-Za-z]{2}[\\s-]?\\d{2}[\\s-]?[A-Za-z0-9]{3}[\\s-]?[A-Za-z]{2}[\\s-]?\\d{2}';

const COMPACT_PATTERN = /^[A-Z]{2}\d{2}[A-Z0-9]{3}[A-Z]{2}\d{2}$/;

export function normalizePostcodeInput(value) {
  const compact = String(value || '')
    .trim()
    .replace(/[\s-]/g, '')
    .toUpperCase();
  return COMPACT_PATTERN.test(compact) ? compact : null;
}

export function formatPostcodeInput(compact) {
  if (!compact || compact.length !== 11) return '';
  return [
    compact.slice(0, 2),
    compact.slice(2, 4),
    compact.slice(4, 7),
    compact.slice(7, 9),
    compact.slice(9, 11),
  ].join(' ');
}

export function formatPostcodeArea(value) {
  const compact = normalizePostcodeInput(value);
  if (!compact) return '';
  return `${compact.slice(0, 2)} ${compact.slice(2, 4)} ${compact.slice(4, 7)}`;
}

function extractCoordinates(value) {
  if (!value || typeof value !== 'object') return null;
  const candidates = [
    value.coordinate,
    value.coordinates,
    value.geo_location,
    value.location,
  ];
  for (const candidate of candidates) {
    if (
      Array.isArray(candidate) &&
      candidate.length >= 2 &&
      Number.isFinite(Number(candidate[0])) &&
      Number.isFinite(Number(candidate[1]))
    )
      return {
        latitude: Number(candidate[0]),
        longitude: Number(candidate[1]),
      };
    if (candidate && typeof candidate === 'object') {
      const latitude = candidate.latitude ?? candidate.lat;
      const longitude = candidate.longitude ?? candidate.lng ?? candidate.lon;
      if (
        Number.isFinite(Number(latitude)) &&
        Number.isFinite(Number(longitude))
      )
        return {
          latitude: Number(latitude),
          longitude: Number(longitude),
        };
    }
  }
  const latitude = value.latitude ?? value.lat;
  const longitude = value.longitude ?? value.lng ?? value.lon;
  if (Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude)))
    return { latitude: Number(latitude), longitude: Number(longitude) };
  return null;
}

export function postcodeFromLookup(data, raw) {
  const compact = normalizePostcodeInput(data?.postcode) || normalizePostcodeInput(raw);
  if (!compact) return null;
  const coordinates = extractCoordinates(data);
  const address = data?.administrative_address || {};
  return {
    postcode: compact,
    display: formatPostcodeInput(compact),
    area: formatPostcodeArea(compact),
    source: 'nipost',
    valid: data?.valid !== false,
    latitude: coordinates?.latitude ?? null,
    longitude: coordinates?.longitude ?? null,
    state: address.state_name || '',
    lga: address.lga_name || '',
    locality: address.locality_name || '',
    zone: address.zone || '',
    address: data?.recent_house_address?.recent || '',
  };
}

export function postcodeFromReverse(data) {
  const unit = data?.unit || {};
  const compact = normalizePostcodeInput(unit.postcode || data?.postcode);
  if (!compact) return null;
  const coordinates = extractCoordinates(data) || extractCoordinates(unit);
  return {
    postcode: compact,
    display: formatPostcodeInput(compact),
    area: formatPostcodeArea(compact),
    source: 'nipost',
    valid: data?.found !== false,
    latitude: coordinates?.latitude ?? null,
    longitude: coordinates?.longitude ?? null,
    state: unit.state_name || data?.state || '',
    lga: unit.lga_name || '',
    locality: unit.locality_name || '',
    zone: '',
    address: unit.address || unit.display || '',
    confidence: unit.confidence || '',
  };
}

export function parseMapLink(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  const patterns = [
    /[!&?]3d(-?\d+(?:\.\d+)?)[!&]4d(-?\d+(?:\.\d+)?)/i,
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /[?&]q=(-?\d+(?:\.\d+)?)[, ]+(-?\d+(?:\.\d+)?)/i,
    /(?:^|\s)(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)(?:\s|$)/,
  ];
  for (const pattern of patterns) {
    const match = decoded.match(pattern);
    if (!match) continue;
    const latitude = Number(match[1]);
    const longitude = Number(match[2]);
    if (
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      longitude >= -180 &&
      longitude <= 180
    )
      return { latitude, longitude };
  }
  return null;
}
