import { BadRequestException } from '@nestjs/common';

/**
 * Nigeria's National Digital Alphanumeric Postcode System (NDAPS).
 * Five segments: state (2 letters), LGA (2 digits), district (3
 * alphanumeric), area (2 letters), building unit (2 digits).
 * Example: EK-01-A03-FK-01. Separators (spaces/hyphens) and case are
 * insignificant.
 */
export const POSTCODE_COMPACT_PATTERN =
  /^[A-Z]{2}(0[1-9]|[1-9][0-9])[A-Z0-9]{3}[A-Z]{2}(0[1-9]|[1-9][0-9])$/;

export function normalizePostcode(postcode: string): string {
  const compact = postcode.trim().replace(/[\s-]/g, '').toUpperCase();

  if (!POSTCODE_COMPACT_PATTERN.test(compact)) {
    throw new BadRequestException(
      'Invalid postcode format. Expected a 5-segment NIPOST code such as EK-01-A03-FK-01',
    );
  }

  return compact;
}

export function formatPostcodeDisplay(compact: string): string {
  return [
    compact.slice(0, 2),
    compact.slice(2, 4),
    compact.slice(4, 7),
    compact.slice(7, 9),
    compact.slice(9, 11),
  ].join(' ');
}

export function formatPostcodeArea(postcode: string): string {
  const compact = normalizePostcode(postcode);
  return `${compact.slice(0, 2)} ${compact.slice(2, 4)} ${compact.slice(4, 7)}`;
}

export function extractNipostCoordinates(
  result: unknown,
): { latitude: number; longitude: number } | null {
  if (!result || typeof result !== 'object') return null;
  const value = result as Record<string, unknown>;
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
      candidate.every((item) => Number.isFinite(Number(item)))
    ) {
      return {
        latitude: Number(candidate[0]),
        longitude: Number(candidate[1]),
      };
    }
    if (candidate && typeof candidate === 'object') {
      const point = candidate as Record<string, unknown>;
      const latitude = point.latitude ?? point.lat;
      const longitude = point.longitude ?? point.lng ?? point.lon;
      if (Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude)))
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
