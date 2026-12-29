import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api.js';
import {
  clearGeographyCache,
  fetchLgas,
  fetchStates,
  reverseLookup,
  toNationalArea,
} from './geography.js';

vi.mock('./api.js', () => ({ api: vi.fn() }));

describe('geography client', () => {
  beforeEach(() => {
    api.mockReset();
    clearGeographyCache();
  });

  it('loads and caches the national state list', async () => {
    api.mockResolvedValue([{ code: '24', name: 'Lagos' }]);

    await expect(fetchStates()).resolves.toEqual([
      { code: '24', name: 'Lagos' },
    ]);
    await fetchStates();

    expect(api).toHaveBeenCalledTimes(1);
    expect(api).toHaveBeenCalledWith('/geography/states');
  });

  it('loads LGAs for a state and encodes the code', async () => {
    api.mockResolvedValue([{ id: '24-11', name: 'Ikeja' }]);

    await expect(fetchLgas('24')).resolves.toEqual([
      { id: '24-11', name: 'Ikeja' },
    ]);
    expect(api).toHaveBeenCalledWith('/geography/states/24/lgas');
  });

  it('looks up the nearest LGA for a coordinate', async () => {
    api.mockResolvedValue({ lga: { id: '24-11', name: 'Ikeja' } });

    await expect(reverseLookup(6.6, 3.35)).resolves.toEqual({
      lga: { id: '24-11', name: 'Ikeja' },
    });
    expect(api).toHaveBeenCalledWith(
      '/geography/reverse?lat=6.6&lng=3.35&maxDistanceKm=25',
    );
  });

  it('normalizes an LGA into a profile selection', () => {
    expect(
      toNationalArea(
        {
          id: '24-11',
          stateCode: '24',
          name: 'Ikeja',
          latitude: '6.6',
          longitude: '3.35',
        },
        { name: 'Lagos' },
      ),
    ).toEqual({
      stateCode: '24',
      stateName: 'Lagos',
      lgaId: '24-11',
      lgaName: 'Ikeja',
      latitude: 6.6,
      longitude: 3.35,
    });
  });
});
