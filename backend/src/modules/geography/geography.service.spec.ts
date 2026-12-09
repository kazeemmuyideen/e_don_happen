import { BadRequestException, NotFoundException } from '@nestjs/common';
import { GeographyService } from './geography.service.js';

describe('GeographyService', () => {
  const service = new GeographyService();

  beforeAll(() => service.onModuleInit());

  it('loads complete INEC national coverage', () => {
    expect(service.stats()).toMatchObject({
      states: 37,
      lgas: 774,
      wards: 8809,
    });
  });

  it('lists LGAs and wards by their parent geography', () => {
    const state = service.getState('24');
    expect(state.name).toBe('Lagos');

    const lgas = service.listLgas('24');
    expect(lgas).toHaveLength(state.lgaCount);
    expect(lgas.every((lga) => lga.stateCode === '24')).toBe(true);

    const lga = lgas.find((item) => item.name === 'Ikeja');
    expect(lga).toBeDefined();
    expect(service.listWards(lga!.id).length).toBe(lga!.wardCount);
  });

  it('resolves state, LGA, and ward codes into display names', () => {
    expect(service.resolveLocation({ lgaId: '24-11' })).toMatchObject({
      stateCode: '24',
      stateName: 'Lagos',
      lgaId: '24-11',
    });
    expect(service.resolveLocation({ stateCode: '1' })).toMatchObject({
      stateCode: '01',
      stateName: 'Abia',
    });
    expect(service.getState('fct')).toMatchObject({
      code: '37',
      name: 'FCT',
    });
    expect(service.findStateByName('Federal Capital Territory')?.code).toBe(
      '37',
    );
  });

  it('rejects mismatched or unknown geography codes', () => {
    expect(() =>
      service.resolveLocation({ stateCode: '01', lgaId: '24-11' }),
    ).toThrow(BadRequestException);
    expect(() => service.resolveLocation({ lgaId: '99-99' })).toThrow(
      BadRequestException,
    );
    expect(() => service.getState('99')).toThrow(NotFoundException);
  });

  it('searches states, LGAs, and wards with ranking', () => {
    const results = service.search('ikeja', 10);
    expect(results[0]).toMatchObject({
      type: 'lga',
      name: 'Ikeja',
      stateName: 'Lagos',
    });
    expect(service.search('lagos', 10).some((item) => item.type === 'state')).toBe(
      true,
    );
    expect(service.search('abuja', 10)[0]).toMatchObject({
      type: 'state',
      name: 'FCT',
    });
    expect(service.search('eziama', 10).some((item) => item.type === 'ward')).toBe(
      true,
    );
  });

  it('finds the nearest LGA centroid within a bounded radius', () => {
    const lga = service.getLga('24-11');
    expect(
      service.nearestLga(lga.latitude, lga.longitude),
    ).toMatchObject({ id: lga.id });
    expect(service.nearestLga(-33.9, 18.4)).toBeNull();
  });
});
