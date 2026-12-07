import { STATUS_HELP } from '../data/areas.js';

export default function StatusBadge({ state }) {
  const color =
    state === 'verified'
      ? 'bg-green-100 text-green-800'
      : state === 'disputed'
        ? 'bg-red-100 text-red-800'
        : state === 'corroborated'
          ? 'bg-blue-100 text-blue-800'
          : state === 'removed'
            ? 'bg-gray-100 text-gray-800'
            : state === 'under_review'
              ? 'bg-sky-100 text-sky-800'
              : 'bg-amber-100 text-amber-800';
  return (
    <span
      title={STATUS_HELP[state]}
      className={`rounded-full px-3 py-1 text-xs font-bold capitalize ${color}`}
    >
      {state}
    </span>
  );
}
