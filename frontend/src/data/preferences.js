export const CATEGORY_LABELS = {
  traffic: 'Traffic and road conditions',
  weather: 'Weather and flooding',
  fire: 'Fire and smoke',
  security: 'Safety and security',
  medical: 'Medical emergencies',
  utilities: 'Power, water and utilities',
  community: 'Community notices',
  event: 'Local events',
  other: 'Other local updates',
};

export const CATEGORY_DESCRIPTIONS = {
  traffic: 'Junctions, congestion, road closures and bus stops.',
  weather: 'Heavy rain, flooding, storms and fallen trees.',
  fire: 'Visible smoke, fires and hazardous smells.',
  security: 'Public safety concerns and suspicious activity.',
  medical: 'Accidents and requests for medical attention.',
  utilities: 'Outages, leaks and broken public infrastructure.',
  community: 'Neighbourhood notices from verified local groups.',
  event: 'Gatherings, markets and street events.',
  other: 'Anything else that does not fit the categories above.',
};

export const PREFERENCE_CATEGORIES = Object.entries(CATEGORY_LABELS).map(
  ([key, label]) => ({
    key,
    label,
    description: CATEGORY_DESCRIPTIONS[key] || '',
  }),
);
