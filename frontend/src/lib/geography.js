import { api } from './api.js';

const cache = new Map();

function cached(key, load) {
  if (!cache.has(key)) {
    cache.set(
      key,
      load().catch((error) => {
        cache.delete(key);
        throw error;
      }),
    );
  }
  return cache.get(key);
}

export function fetchStates() {
  return cached('states', async () => {
    const data = await api('/geography/states');
    return Array.isArray(data) ? data : [];
  });
}

export function fetchLgas(stateCode) {
  return cached(`lgas:${stateCode}`, async () => {
    const data = await api(`/geography/states/${encodeURIComponent(stateCode)}/lgas`);
    return Array.isArray(data) ? data : [];
  });
}

export function fetchWards(lgaId) {
  return cached(`wards:${lgaId}`, async () => {
    const data = await api(`/geography/lgas/${encodeURIComponent(lgaId)}/wards`);
    return Array.isArray(data) ? data : [];
  });
}

export function searchGeography(query, limit = 20, signal) {
  return api(
    `/geography/search?q=${encodeURIComponent(query)}&limit=${encodeURIComponent(limit)}`,
    { signal },
  );
}

export function reverseLookup(latitude, longitude, maxDistanceKm = 25) {
  return api(
    `/geography/reverse?lat=${encodeURIComponent(latitude)}&lng=${encodeURIComponent(longitude)}&maxDistanceKm=${encodeURIComponent(maxDistanceKm)}`,
  );
}

export function toNationalArea(lga, state) {
  return {
    stateCode: lga.stateCode,
    stateName: state?.name || '',
    lgaId: lga.id,
    lgaName: lga.name,
    latitude: Number(lga.latitude),
    longitude: Number(lga.longitude),
  };
}

export function clearGeographyCache() {
  cache.clear();
}
