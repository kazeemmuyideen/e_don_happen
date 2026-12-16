import { categoryMeta } from '../data/areas.js';

export default function CategoryBadge({ category, className = '' }) {
  const meta = categoryMeta(category);
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em] ring-1 ring-inset ring-black/5 ${meta.tone} ${className}`}
    >
      {meta.label}
    </span>
  );
}
