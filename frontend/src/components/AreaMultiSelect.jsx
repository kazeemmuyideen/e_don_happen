import { AREAS } from '../data/areas.js';

export default function AreaMultiSelect({
  value = [],
  onChange,
  max = 3,
  label = 'Areas',
}) {
  const names = Object.keys(AREAS);

  function toggle(name) {
    if (value.includes(name)) {
      const next = value.filter((item) => item !== name);
      if (next.length) onChange(next);
      return;
    }
    if (value.length < max) onChange([...value, name]);
  }

  return (
    <div>
      <p className="text-xs font-bold">{label}</p>
      <div
        role="group"
        aria-label={label}
        className="mt-2 flex flex-wrap gap-2"
      >
        {names.map((name) => {
          const selected = value.includes(name);
          const disabled = !selected && value.length >= max;
          return (
            <button
              key={name}
              type="button"
              aria-pressed={selected}
              disabled={disabled}
              onClick={() => toggle(name)}
              className={`rounded-full border px-3 py-1.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40 ${
                selected
                  ? 'border-primary bg-primary text-white'
                  : 'border-ink/15 bg-white text-ink hover:bg-primary-soft'
              }`}
            >
              {name}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-ink-soft">
        Choose up to {max} areas. The first is your primary area.
      </p>
    </div>
  );
}
