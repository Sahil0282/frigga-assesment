import { Link } from 'react-router';
import { StatusDot } from '../ui/StatusBadge.jsx';
import {
  STATUS_META,
  describeError,
  displayStatus,
  formatInterval,
  formatMs,
  formatPct,
  timeAgo,
} from '../../utils/format.js';

function uptimeTone(pct) {
  if (pct === null || pct === undefined) return 'text-muted';
  if (pct >= 99) return 'text-up';
  if (pct >= 95) return 'text-degraded';
  return 'text-down';
}

export function MonitorList({ monitors, uptime = {} }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-white">
      <div className="hidden grid-cols-[minmax(0,1fr)_7rem_6rem_7rem] gap-4 border-b border-line bg-slate-50 px-5 py-2.5 text-xs font-medium tracking-wide text-muted uppercase md:grid">
        <span>Monitor</span>
        <span className="text-right">Uptime 24h</span>
        <span className="text-right">Response</span>
        <span className="text-right">Last check</span>
      </div>
      <ul className="divide-y divide-line">
        {monitors.map((monitor) => {
          const status = displayStatus(monitor);
          const stats = uptime[monitor.id];
          const problem =
            !monitor.isPaused && describeError(monitor.lastError, monitor.lastStatusCode);
          return (
            <li key={monitor.id}>
              <Link
                to={`/monitors/${monitor.id}`}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-5 py-4 transition-colors hover:bg-slate-50 md:grid-cols-[minmax(0,1fr)_7rem_6rem_7rem]"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <StatusDot status={status} />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{monitor.name}</p>
                    <p className="truncate text-sm text-muted">
                      <span className="font-mono text-xs">{monitor.url}</span>
                      <span className="mx-1.5 text-slate-300">·</span>
                      {STATUS_META[status].label}
                      {problem && <span className="text-down"> — {problem}</span>}
                      <span className="hidden sm:inline">
                        <span className="mx-1.5 text-slate-300">·</span>every{' '}
                        {formatInterval(monitor.intervalSec)}
                      </span>
                    </p>
                  </div>
                </div>
                <span
                  className={`tabular text-right text-sm font-medium ${uptimeTone(stats?.uptimePct)}`}
                >
                  {formatPct(stats?.uptimePct)}
                </span>
                <span className="tabular hidden text-right text-sm text-ink md:block">
                  {formatMs(monitor.lastResponseMs)}
                </span>
                <span className="hidden text-right text-sm text-muted md:block">
                  {timeAgo(monitor.lastCheckedAt)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
