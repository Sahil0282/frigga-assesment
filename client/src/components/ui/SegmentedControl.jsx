/** A row of mutually exclusive tab buttons, e.g. 24 hours / 7 days / 30 days. */
export function SegmentedControl({ options, value, onChange, label, size = 'sm' }) {
  const padding = size === 'sm' ? 'px-3 py-1 text-xs' : 'px-3 py-1.5 text-sm';
  return (
    <div className="inline-flex rounded-lg bg-slate-100 p-0.5" role="tablist" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={value === option.value}
          onClick={() => onChange(option.value)}
          className={`rounded-md font-medium transition-colors ${padding} ${
            value === option.value ? 'bg-white text-ink shadow-xs' : 'text-muted hover:text-ink'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
