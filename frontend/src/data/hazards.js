// Simplified, illustrative flood/hazard-prone corridors for Lagos.
// Geometry is approximate and intended as a caution overlay, not an
// official flood map or emergency guidance.
export const LAGOS_HAZARDS = [
  {
    id: 'lekki-corridor',
    name: 'Lekki–Epe corridor',
    severity: 'high',
    polygon: [
      [6.4409, 3.4701],
      [6.4701, 3.5201],
      [6.5201, 3.5601],
      [6.5601, 3.6101],
      [6.5401, 3.6301],
      [6.4901, 3.5801],
      [6.4401, 3.5301],
      [6.4101, 3.4901],
    ],
  },
  {
    id: 'vi-ikoyi-waterfront',
    name: 'Victoria Island / Ikoyi waterfront',
    severity: 'high',
    polygon: [
      [6.4201, 3.3801],
      [6.4401, 3.4101],
      [6.4551, 3.4301],
      [6.4351, 3.4451],
      [6.4151, 3.4201],
      [6.4051, 3.3951],
    ],
  },
  {
    id: 'lagos-island',
    name: 'Lagos Island waterfront',
    severity: 'medium',
    polygon: [
      [6.4401, 3.3601],
      [6.4601, 3.3751],
      [6.4551, 3.3951],
      [6.4351, 3.3851],
      [6.4301, 3.3651],
    ],
  },
  {
    id: 'mile2-apapa',
    name: 'Apapa / Mile 2 lowlands',
    severity: 'high',
    polygon: [
      [6.4401, 3.3201],
      [6.4701, 3.3401],
      [6.4651, 3.3651],
      [6.4351, 3.3501],
      [6.4251, 3.3301],
    ],
  },
  {
    id: 'ikorodu-riverine',
    name: 'Ikorodu riverine areas',
    severity: 'medium',
    polygon: [
      [6.6001, 3.5001],
      [6.6401, 3.5301],
      [6.6601, 3.5601],
      [6.6301, 3.5751],
      [6.5951, 3.5451],
      [6.5801, 3.5151],
    ],
  },
  {
    id: 'badagry-lowland',
    name: 'Badagry creeks',
    severity: 'medium',
    polygon: [
      [6.4201, 2.8801],
      [6.4501, 2.9201],
      [6.4401, 2.9601],
      [6.4051, 2.9351],
      [6.3951, 2.9001],
    ],
  },
];

export const HAZARD_COLORS = {
  high: '#dc2626',
  medium: '#f59e0b',
  low: '#f59e0b',
};

export function hazardFeatureCollection() {
  return {
    type: 'FeatureCollection',
    features: LAGOS_HAZARDS.map((hazard) => ({
      type: 'Feature',
      properties: {
        id: hazard.id,
        name: hazard.name,
        severity: hazard.severity,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [hazard.polygon.map(([lat, lng]) => [lng, lat])],
      },
    })),
  };
}
