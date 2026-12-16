import { STATUS_HELP } from '../data/areas.js';

export default function StatusBadge({ state }) {
  const color =
    state === 'verified'
      ? 'bg-green-100 text-green-800 ring-green-200'
      : state === 'disputed'
        ? 'bg-red-100 text-red-800 ring-red-200'
        : state === 'corroborated'
          ? 'bg-blue-100 text-blue-800 ring-blue-200'
          : state === 'removed'
            ? 'bg-gray-100 text-gray-800 ring-gray-200'
            : state === 'under_review'
              ? 'bg-sky-100 text-sky-800 ring-sky-200'
              : 'bg-amber-100 text-amber-800 ring-amber-200';
  const label = String(state || 'unverified').replaceAll('_', ' ');
  return (
    <span
      title={STATUS_HELP[state]}
      className={`inline-flex items-center rounded-full px-3 py-1 text-[11px] font-bold capitalize ring-1 ring-inset ${color}`}
    >
      {label}
    </span>
  );
}
