export const REPORT_STATES = [
  { value: '', label: 'All states' },
  { value: 'unverified', label: 'Unverified' },
  { value: 'corroborated', label: 'Corroborated' },
  { value: 'verified', label: 'Verified' },
  { value: 'disputed', label: 'Disputed' },
  { value: 'resolved', label: 'Resolved' },
];

export const FEED_WINDOWS = [
  { value: '', label: 'Any time' },
  { value: '1', label: 'Last 24 hours' },
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
];

export function sinceForWindow(value, now = Date.now()) {
  if (!value) return undefined;
  const days = Number(value);
  if (!Number.isFinite(days) || days <= 0) return undefined;
  return new Date(now - Math.min(days, 365) * 86_400_000).toISOString();
}
