import NationwideAreaPicker from './NationwideAreaPicker.jsx';
import PostcodeFinder from './PostcodeFinder.jsx';

export default function LocationSetup({
  id,
  title = 'Your area',
  description = 'Start with your Lagos LGA, or choose any other state. You can add a postcode if you know it — postcodes are optional.',
  areas,
  onAreasChange,
  postcode,
  onPostcodeChange,
  postcodeLabel = 'Postcode location',
  showPostcode = true,
  className = '',
}) {
  return (
    <section
      id={id}
      className={`rounded-2xl border border-ink/10 bg-white p-4 sm:p-5 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold">{title}</h3>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-ink-soft">
            {description}
          </p>
        </div>
        <span className="rounded-full bg-primary-soft px-2.5 py-1 text-[11px] font-bold text-primary-dark">
          State + LGA
        </span>
      </div>
      <div className="mt-4">
        <NationwideAreaPicker
          value={areas}
          onChange={onAreasChange}
          label="State and LGA"
        />
      </div>
      {showPostcode && (
        <details className="mt-4 rounded-xl border border-ink/10 bg-ink/[0.02]">
          <summary className="cursor-pointer px-3 py-2.5 text-sm font-bold marker:text-primary-dark">
            {postcode?.display
              ? `Postcode added: ${postcode.display}`
              : 'I know my postcode (optional)'}
          </summary>
          <div className="border-t border-ink/10 p-3">
            <p className="mb-3 text-xs leading-relaxed text-ink-soft">
              A postcode gives you a more precise feed. If you do not know it,
              your state and LGA are enough.
            </p>
            <PostcodeFinder
              value={postcode}
              onChange={onPostcodeChange}
              label={postcodeLabel}
              compact
            />
          </div>
        </details>
      )}
    </section>
  );
}
