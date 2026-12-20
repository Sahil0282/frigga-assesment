import { formatPct } from '../../utils/format.js';

function barColor(pct) {
  if (pct === null) return 'bg-slate-200';
  if (pct >= 99.5) return 'bg-up';
  if (pct >= 95) return 'bg-degraded';
  return 'bg-down';
}

/** One bar per time bucket, coloured by that bucket's uptime. */
export function UptimeBar({ series }) {
  return (
    <div>
      <div className="flex h-9 items-stretch gap-[2px]" role="list" aria-label="Uptime per period">
        {series.map((point) => {
          const label = `${new Date(point.t).toLocaleString()}: ${
            point.checks
              ? `${formatPct(point.uptimePct)} uptime (${point.checks} checks)`
              : 'no checks'
          }`;
          return (
            <span
              key={point.t}
              role="listitem"
              title={label}
              aria-label={label}
              className={`min-w-[3px] flex-1 rounded-[2px] ${barColor(point.uptimePct)}`}
            />
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-muted">
        <span>
          {new Date(series[0]?.t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
        </span>
        <span>now</span>
      </div>
    </div>
  );
}
