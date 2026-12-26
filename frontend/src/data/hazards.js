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

/** Approximate circular risk zone as a polygon ring ([lat, lng] pairs). */
export function circlePolygon(lat, lng, radiusKm, points = 16) {
  const ring = [];
  const latDeg = radiusKm / 111;
  for (let i = 0; i < points; i += 1) {
    const angle = (i / points) * Math.PI * 2;
    const dy = Math.sin(angle) * latDeg;
    const dx = Math.cos(angle) * latDeg;
    ring.push([
      Number((lat + dy).toFixed(4)),
      Number((lng + dx / Math.max(0.2, Math.cos((lat * Math.PI) / 180))).toFixed(4)),
    ]);
  }
  return ring;
}

// Illustrative nationwide risk zones (flood/erosion-prone corridors).
// Approximate geometry for a caution overlay only — not an official
// flood map, warning system, or emergency guidance.
export const NATIONWIDE_HAZARDS = [
  {
    id: 'ph-waterfront',
    name: 'Port Harcourt waterfront',
    severity: 'high',
    polygon: circlePolygon(4.8156, 7.0496, 18),
  },
  {
    id: 'yenagoa-creeks',
    name: 'Yenagoa creek plains',
    severity: 'high',
    polygon: circlePolygon(4.929, 6.266, 22),
  },
  {
    id: 'warri-effurun',
    name: 'Warri–Effurun lowlands',
    severity: 'high',
    polygon: circlePolygon(5.517, 5.75, 16),
  },
  {
    id: 'calabar-coast',
    name: 'Calabar coastal belt',
    severity: 'medium',
    polygon: circlePolygon(4.95, 8.33, 15),
  },
  {
    id: 'onitsha-river',
    name: 'Onitsha river banks',
    severity: 'medium',
    polygon: circlePolygon(6.145, 6.81, 12),
  },
  {
    id: 'lokoja-confluence',
    name: 'Niger–Benue confluence (Lokoja)',
    severity: 'high',
    polygon: circlePolygon(7.796, 6.74, 20),
  },
  {
    id: 'makurdi-floodplain',
    name: 'Makurdi floodplain',
    severity: 'medium',
    polygon: circlePolygon(7.73, 8.53, 16),
  },
  {
    id: 'maiduguri-plains',
    name: 'Maiduguri plains',
    severity: 'high',
    polygon: circlePolygon(11.833, 13.15, 22),
  },
  {
    id: 'kano-river',
    name: 'Kano river corridor',
    severity: 'medium',
    polygon: circlePolygon(12.0, 8.52, 14),
  },
  {
    id: 'jalingo-plains',
    name: 'Jalingo plains',
    severity: 'medium',
    polygon: circlePolygon(8.89, 11.36, 15),
  },
  {
    id: 'ibadan-ogunpa',
    name: 'Ibadan Ogunpa basin',
    severity: 'medium',
    polygon: circlePolygon(7.3775, 3.947, 12),
  },
  {
    id: 'jos-erosion',
    name: 'Jos erosion gullies',
    severity: 'high',
    polygon: circlePolygon(9.89, 8.89, 12),
  },
  {
    id: 'abuja-plains',
    name: 'Abuja surrounding plains',
    severity: 'low',
    polygon: circlePolygon(9.0579, 7.4951, 14),
  },
  {
    id: 'enkweresi-lowland',
    name: 'Aboh/Nsukka–Enugu lowlands',
    severity: 'low',
    polygon: circlePolygon(6.85, 7.35, 10),
  },
];

export const ALL_HAZARDS = [...LAGOS_HAZARDS, ...NATIONWIDE_HAZARDS];

export const HAZARD_COLORS = {
  high: '#dc2626',
  medium: '#f59e0b',
  low: '#f59e0b',
};

export function hazardFeatureCollection() {
  return {
    type: 'FeatureCollection',
    features: ALL_HAZARDS.map((hazard) => ({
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
