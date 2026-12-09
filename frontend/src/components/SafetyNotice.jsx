export default function SafetyNotice({ className = '' }) {
  return (
    <div
      className={`flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-950 ${className}`}
    >
      <strong className="font-extrabold">Emergency?</strong>
      <span>
        Call <a className="font-extrabold underline" href="tel:112">112</a>.
        E don happen shares community reports and does not dispatch police,
        fire or ambulance services.
      </span>
    </div>
  );
}
