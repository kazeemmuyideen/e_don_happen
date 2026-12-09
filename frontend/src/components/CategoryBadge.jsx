import { categoryMeta } from '../data/areas.js';

export default function CategoryBadge({ category, className = '' }) {
  const meta = categoryMeta(category);
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${meta.tone} ${className}`}
    >
      {meta.label}
    </span>
  );
}
