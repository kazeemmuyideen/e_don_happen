import { REASON_TEMPLATES } from '../data/moderation.js';

export default function ReasonTemplates({ state, onSelect, disabled = false }) {
  const groups =
    state === 'all'
      ? Object.entries(REASON_TEMPLATES)
      : [[state, REASON_TEMPLATES[state] || []]];
  const available = groups.filter(([, templates]) => templates.length);
  if (!available.length) return null;

  return (
    <div className="mt-3 space-y-3">
      {available.map(([group, templates]) => (
        <div key={group}>
          <p className="text-xs font-bold text-ink-soft">
            Quick reason templates for {group}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {templates.map((template) => (
              <button
                key={template.label}
                type="button"
                className="rounded-full border border-ink/15 bg-white px-3 py-1.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40"
                disabled={disabled}
                aria-label={`Use ${template.label} reason template`}
                onClick={() => onSelect(template.text)}
              >
                {template.label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
