import { describe, expect, it } from 'vitest';
import {
  listSavedPlaces,
  removeSavedPlace,
  saveSavedPlace,
} from './savedPlaces.js';

const KEY = 'signal:saved-places';

describe('saved places', () => {
  it('saves a place with defaults and reads it back', () => {
    const places = saveSavedPlace({ postcode: 'AB12CDEFG34' });

    expect(places).toHaveLength(1);
    expect(places[0]).toMatchObject({
      postcode: 'AB12CDEFG34',
      display: 'AB12CDEFG34',
      area: '',
      lga: '',
      locality: '',
      state: '',
      latitude: null,
      longitude: null,
    });
    expect(places[0].id).toEqual(expect.any(String));
    expect(Number.isNaN(Date.parse(places[0].savedAt))).toBe(false);
    expect(listSavedPlaces()).toEqual(places);
  });

  it('keeps all supplied place fields', () => {
    const [place] = saveSavedPlace({
      postcode: ' AB12CDEFG34 ',
      display: 'AB 12 CDE FG 34',
      area: 'AB 12 CDE',
      lga: 'Ikeja',
      locality: 'Allen',
      state: 'Lagos',
      latitude: 6.5,
      longitude: 3.4,
    });

    expect(place).toMatchObject({
      postcode: 'AB12CDEFG34',
      display: 'AB 12 CDE FG 34',
      area: 'AB 12 CDE',
      lga: 'Ikeja',
      locality: 'Allen',
      state: 'Lagos',
      latitude: 6.5,
      longitude: 3.4,
    });
  });

  it('replaces a duplicate postcode instead of adding a second entry', () => {
    saveSavedPlace({ postcode: 'AB12CDEFG34', display: 'First' });
    const places = saveSavedPlace({
      postcode: 'AB12CDEFG34',
      display: 'Second',
    });

    expect(places).toHaveLength(1);
    expect(places[0].display).toBe('Second');
  });

  it('keeps only the eight most recent places', () => {
    for (let index = 1; index <= 10; index += 1) {
      saveSavedPlace({ postcode: `PLACE${index}`, display: `Place ${index}` });
    }

    const places = listSavedPlaces();
    expect(places).toHaveLength(8);
    expect(places[0].postcode).toBe('PLACE10');
    expect(places.at(-1).postcode).toBe('PLACE3');
  });

  it('removes a saved place by id', () => {
    const first = saveSavedPlace({ postcode: 'AB12CDEFG34' })[0];
    const second = saveSavedPlace({ postcode: 'ZZ12CDEFG34' })[0];

    expect(removeSavedPlace(first.id)).toEqual([second]);
  });

  it('throws when saving without a postcode', () => {
    expect(() => saveSavedPlace({})).toThrow(
      'Resolve a postcode before saving it.',
    );
    expect(() => saveSavedPlace(null)).toThrow();
  });

  it('treats malformed or non-array storage as empty', () => {
    localStorage.setItem(KEY, '{not json');
    expect(listSavedPlaces()).toEqual([]);

    localStorage.setItem(KEY, JSON.stringify({ postcode: 'AB12CDEFG34' }));
    expect(listSavedPlaces()).toEqual([]);

    localStorage.setItem(
      KEY,
      JSON.stringify([null, {}, { postcode: '' }, { postcode: 'AB12CDEFG34' }]),
    );
    expect(listSavedPlaces()).toEqual([{ postcode: 'AB12CDEFG34' }]);
  });
});
