import { CATEGORIES, categoryMeta } from '../data/areas.js';

export default function CategoryPicker({ value, onChange }) {
  return (
    <fieldset>
      <legend className="text-sm font-bold">What kind of report is this?</legend>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {CATEGORIES.map((category) => {
          const meta = categoryMeta(category);
          const selected = value === category;
          return (
            <button
              key={category}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(category)}
              className={`rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition ${
                selected
                  ? 'border-primary bg-primary-soft text-ink'
                  : 'border-ink/15 bg-white text-ink-soft hover:border-primary/50 hover:bg-primary-soft/60'
              }`}
            >
              <span
                className={`mb-1.5 block size-2 rounded-full ${meta.tone.split(' ')[0]}`}
                aria-hidden
              />
              {meta.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
