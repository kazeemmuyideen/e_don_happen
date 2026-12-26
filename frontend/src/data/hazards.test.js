import { describe, expect, it } from 'vitest';
import {
  ALL_HAZARDS,
  HAZARD_COLORS,
  LAGOS_HAZARDS,
  NATIONWIDE_HAZARDS,
  circlePolygon,
  hazardFeatureCollection,
} from './hazards.js';

describe('hazard data', () => {
  it('keeps Lagos and nationwide zones distinct and combined', () => {
    expect(LAGOS_HAZARDS.length).toBeGreaterThanOrEqual(6);
    expect(NATIONWIDE_HAZARDS.length).toBeGreaterThanOrEqual(10);
    expect(ALL_HAZARDS).toHaveLength(
      LAGOS_HAZARDS.length + NATIONWIDE_HAZARDS.length,
    );
  });

  it('uses unique ids and known severities', () => {
    const ids = ALL_HAZARDS.map((hazard) => hazard.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const hazard of ALL_HAZARDS) {
      expect(Object.keys(HAZARD_COLORS)).toContain(hazard.severity);
      expect(hazard.name.length).toBeGreaterThan(3);
    }
  });

  it('keeps polygons inside Nigeria bounds', () => {
    for (const hazard of ALL_HAZARDS) {
      expect(hazard.polygon.length).toBeGreaterThanOrEqual(3);
      for (const [lat, lng] of hazard.polygon) {
        expect(lat).toBeGreaterThanOrEqual(4);
        expect(lat).toBeLessThanOrEqual(14);
        expect(lng).toBeGreaterThanOrEqual(2.5);
        expect(lng).toBeLessThanOrEqual(15);
      }
    }
  });

  it('circlePolygon returns a closed-shape ring of points', () => {
    const ring = circlePolygon(6.5, 3.4, 10, 8);
    expect(ring).toHaveLength(8);
    expect(ring.every(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng))).toBe(true);
  });

  it('builds a GeoJSON FeatureCollection for every zone', () => {
    const collection = hazardFeatureCollection();
    expect(collection.type).toBe('FeatureCollection');
    expect(collection.features).toHaveLength(ALL_HAZARDS.length);
    expect(collection.features[0].geometry.type).toBe('Polygon');
  });
});
