export default function SafetyNotice({ className = '' }) {
  return (
    <div
      className={`flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-950 ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="size-4 shrink-0 text-amber-700"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M12 3.2 20 7v5.2c0 4.8-3.4 7.8-8 8.8-4.6-1-8-4-8-8.8V7z" />
        <path d="M12 8v4M12 16h.01" />
      </svg>
      <strong className="font-extrabold">Emergency?</strong>
      <span>
        Call <a className="font-extrabold underline" href="tel:112">112</a>.
        E don happen shares community reports and does not dispatch police,
        fire or ambulance services.
      </span>
    </div>
  );
}
