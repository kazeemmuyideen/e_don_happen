import { describe, expect, it } from 'vitest';
import {
  formatPostcodeArea,
  formatPostcodeInput,
  normalizePostcodeInput,
  parseMapLink,
  postcodeFromLookup,
  postcodeFromReverse,
} from './postcode.js';

const COMPACT = 'AB12CDEFG34';

describe('normalizePostcodeInput', () => {
  it('strips spaces and dashes and uppercases valid postcodes', () => {
    expect(normalizePostcodeInput('ab 12 cde fg 34')).toBe(COMPACT);
    expect(normalizePostcodeInput('AB-12-CDE-FG-34')).toBe(COMPACT);
    expect(normalizePostcodeInput(`  ${COMPACT.toLowerCase()}  `)).toBe(COMPACT);
  });

  it('returns null for empty, incomplete or malformed input', () => {
    expect(normalizePostcodeInput('')).toBeNull();
    expect(normalizePostcodeInput(null)).toBeNull();
    expect(normalizePostcodeInput(undefined)).toBeNull();
    expect(normalizePostcodeInput('AB12')).toBeNull();
    expect(normalizePostcodeInput('AB12CDE34FG')).toBeNull();
    expect(normalizePostcodeInput('12345678901')).toBeNull();
  });
});

describe('formatPostcodeInput', () => {
  it('formats an 11-character compact postcode into groups', () => {
    expect(formatPostcodeInput(COMPACT)).toBe('AB 12 CDE FG 34');
  });

  it('returns an empty string unless given exactly 11 characters', () => {
    expect(formatPostcodeInput('')).toBe('');
    expect(formatPostcodeInput(null)).toBe('');
    expect(formatPostcodeInput('AB12CDEFG3')).toBe('');
    expect(formatPostcodeInput(`${COMPACT}X`)).toBe('');
  });
});

describe('formatPostcodeArea', () => {
  it('formats the leading postcode area', () => {
    expect(formatPostcodeArea(COMPACT)).toBe('AB 12 CDE');
    expect(formatPostcodeArea('ab 12 cde fg 34')).toBe('AB 12 CDE');
  });

  it('returns an empty string for invalid postcodes', () => {
    expect(formatPostcodeArea('nope')).toBe('');
    expect(formatPostcodeArea('')).toBe('');
  });
});

describe('parseMapLink', () => {
  it('reads Google Maps !3d/!4d coordinates', () => {
    expect(
      parseMapLink(
        'https://www.google.com/maps/place/Allen+ Avenue/!3d6.5244!4d3.3792?entry=ttu',
      ),
    ).toEqual({ latitude: 6.5244, longitude: 3.3792 });
  });

  it('reads @ latitude,longitude map URLs', () => {
    expect(
      parseMapLink('https://www.google.com/maps/@6.5244,3.3792,15z'),
    ).toEqual({ latitude: 6.5244, longitude: 3.3792 });
  });

  it('reads q latitude,longitude query links, including encoded commas', () => {
    expect(parseMapLink('https://maps.google.com/?q=6.5244,3.3792')).toEqual({
      latitude: 6.5244,
      longitude: 3.3792,
    });
    expect(parseMapLink('https://maps.google.com/?q=6.5244%2C3.3792')).toEqual({
      latitude: 6.5244,
      longitude: 3.3792,
    });
  });

  it('reads plain coordinate pairs', () => {
    expect(parseMapLink('6.5244, 3.3792')).toEqual({
      latitude: 6.5244,
      longitude: 3.3792,
    });
    expect(parseMapLink('-1.5,-2.5')).toEqual({
      latitude: -1.5,
      longitude: -2.5,
    });
  });

  it('rejects empty input, non-links and out-of-range coordinates', () => {
    expect(parseMapLink('')).toBeNull();
    expect(parseMapLink(null)).toBeNull();
    expect(parseMapLink('not a map link')).toBeNull();
    expect(parseMapLink('91, 3')).toBeNull();
    expect(parseMapLink('6.5, 181')).toBeNull();
  });
});

describe('postcodeFromLookup', () => {
  it('maps a full lookup response into a place', () => {
    const place = postcodeFromLookup({
      postcode: 'ab 12 cde fg 34',
      valid: true,
      coordinate: ['6.5244', '3.3792'],
      administrative_address: {
        state_name: 'Lagos',
        lga_name: 'Ikeja',
        locality_name: 'Allen',
        zone: 'South West',
      },
      recent_house_address: { recent: '12 Allen Avenue' },
    });

    expect(place).toEqual({
      postcode: COMPACT,
      display: 'AB 12 CDE FG 34',
      area: 'AB 12 CDE',
      source: 'nipost',
      valid: true,
      latitude: 6.5244,
      longitude: 3.3792,
      state: 'Lagos',
      lga: 'Ikeja',
      locality: 'Allen',
      zone: 'South West',
      address: '12 Allen Avenue',
    });
  });

  it('falls back to the raw input when the response has no postcode', () => {
    const place = postcodeFromLookup({}, 'ab12cdefg34');
    expect(place.postcode).toBe(COMPACT);
    expect(place.valid).toBe(true);
    expect(place.latitude).toBeNull();
    expect(place.longitude).toBeNull();
    expect(place.state).toBe('');
  });

  it('reads object coordinates and marks invalid lookups', () => {
    const place = postcodeFromLookup({
      postcode: COMPACT,
      valid: false,
      coordinates: { lat: '6.5', lng: '3.4' },
    });
    expect(place.valid).toBe(false);
    expect(place.latitude).toBe(6.5);
    expect(place.longitude).toBe(3.4);
  });

  it('returns null when no valid postcode can be resolved', () => {
    expect(postcodeFromLookup({ postcode: 'nope' }, 'bad')).toBeNull();
    expect(postcodeFromLookup(null, null)).toBeNull();
  });
});

describe('postcodeFromReverse', () => {
  it('maps a reverse lookup response into a place', () => {
    const place = postcodeFromReverse({
      found: true,
      coordinate: [6.5244, 3.3792],
      unit: {
        postcode: 'ab12cdefg34',
        state_name: 'Lagos',
        lga_name: 'Ikeja',
        locality_name: 'Allen',
        address: '1 Allen Road',
        confidence: 'high',
      },
    });

    expect(place).toEqual({
      postcode: COMPACT,
      display: 'AB 12 CDE FG 34',
      area: 'AB 12 CDE',
      source: 'nipost',
      valid: true,
      latitude: 6.5244,
      longitude: 3.3792,
      state: 'Lagos',
      lga: 'Ikeja',
      locality: 'Allen',
      zone: '',
      address: '1 Allen Road',
      confidence: 'high',
    });
  });

  it('falls back to top-level postcode/state and unit coordinates', () => {
    const place = postcodeFromReverse({
      found: false,
      postcode: COMPACT,
      state: 'Ogun',
      unit: { latitude: 7.1, longitude: 3.2 },
    });
    expect(place.postcode).toBe(COMPACT);
    expect(place.valid).toBe(false);
    expect(place.state).toBe('Ogun');
    expect(place.latitude).toBe(7.1);
    expect(place.longitude).toBe(3.2);
    expect(place.address).toBe('');
  });

  it('returns null when the response has no usable postcode', () => {
    expect(postcodeFromReverse({ unit: { postcode: 'bad' } })).toBeNull();
    expect(postcodeFromReverse(null)).toBeNull();
  });
});
