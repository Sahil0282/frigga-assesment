import { STATUS_META } from '../../utils/format.js';

export function StatusDot({ status, className = '' }) {
  const meta = STATUS_META[status] ?? STATUS_META.unknown;
  return (
    <span className={`relative inline-flex size-2.5 shrink-0 ${className}`} aria-hidden>
      {status === 'down' && (
        <span
          className={`absolute inline-flex size-full animate-ping rounded-full opacity-60 ${meta.dot}`}
        />
      )}
      <span className={`relative inline-flex size-2.5 rounded-full ${meta.dot}`} />
    </span>
  );
}

export function StatusBadge({ status }) {
  const meta = STATUS_META[status] ?? STATUS_META.unknown;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.badge}`}
    >
      <StatusDot status={status} className="scale-75" />
      {meta.label}
    </span>
  );
}
