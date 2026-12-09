export const AREAS = {
  Yaba: { latitude: 6.5158, longitude: 3.3711 },
  Ikeja: { latitude: 6.6018, longitude: 3.3515 },
  Surulere: { latitude: 6.5, longitude: 3.35 },
  'Eti-Osa': { latitude: 6.4474, longitude: 3.4723 },
  'Lagos Island': { latitude: 6.4541, longitude: 3.3947 },
  Ikorodu: { latitude: 6.6194, longitude: 3.5105 },
};
export const CATEGORIES = [
  'traffic',
  'weather',
  'fire',
  'security',
  'medical',
  'utilities',
  'community',
  'event',
  'other',
];

export const CATEGORY_META = {
  traffic: { label: 'Traffic', tone: 'bg-amber-100 text-amber-950' },
  weather: { label: 'Weather', tone: 'bg-sky-100 text-sky-950' },
  fire: { label: 'Fire', tone: 'bg-red-100 text-red-950' },
  security: { label: 'Security', tone: 'bg-indigo-100 text-indigo-950' },
  medical: { label: 'Medical', tone: 'bg-rose-100 text-rose-950' },
  utilities: { label: 'Utilities', tone: 'bg-teal-100 text-teal-950' },
  community: { label: 'Community', tone: 'bg-emerald-100 text-emerald-950' },
  event: { label: 'Event', tone: 'bg-violet-100 text-violet-950' },
  other: { label: 'Other', tone: 'bg-slate-100 text-slate-900' },
};

export function categoryMeta(category) {
  return (
    CATEGORY_META[String(category || '').toLowerCase()] || {
      label: String(category || 'Report'),
      tone: 'bg-slate-100 text-slate-900',
    }
  );
}
export function areaQuery(name, radiusKm, category) {
  const query = new URLSearchParams({
    ...AREAS[name],
    radius: String(radiusKm * 1000),
  });
  if (category) query.set('category', category);
  return query;
}

export const STATUS_HELP = {
  under_review: 'A moderator has opened this report for review.',
  unverified: 'Submitted by a resident; not independently verified.',
  corroborated:
    'At least two independent residents confirmed firsthand observations. This is not moderator verification.',
  disputed: 'A resident has challenged this report. Treat it with caution.',
  verified:
    'A moderator reviewed this report and recorded a reason for verification.',
  resolved: 'This incident has been marked resolved.',
  stale: 'This report may no longer reflect current conditions.',
  removed: 'This report was removed from public view.',
};
