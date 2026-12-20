import { Link } from 'react-router';
import { useNow } from '../../hooks/useNow.js';
import { describeError, formatDateTime, formatDuration, timeAgo } from '../../utils/format.js';

const RESOLUTION_LABEL = {
  recovered: 'Recovered',
  monitor_changed: 'Closed (monitor changed)',
};

export function IncidentList({ incidents, showMonitor = true }) {
  const now = useNow();
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
      {incidents.map((incident) => {
        const duration = incident.isOpen
          ? now - new Date(incident.startedAt).getTime()
          : incident.durationMs;
        return (
          <li key={incident.id} className="flex flex-wrap items-start gap-x-6 gap-y-2 px-5 py-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {incident.isOpen ? (
                  <span className="rounded-full bg-down-soft px-2 py-0.5 text-xs font-medium text-down">
                    Ongoing
                  </span>
                ) : (
                  <span className="rounded-full bg-up-soft px-2 py-0.5 text-xs font-medium text-up">
                    {RESOLUTION_LABEL[incident.resolution] ?? 'Resolved'}
                  </span>
                )}
                {showMonitor &&
                  (incident.monitor ? (
                    <Link
                      to={`/monitors/${incident.monitor.id}`}
                      className="font-medium hover:underline"
                    >
                      {incident.monitor.name}
                    </Link>
                  ) : (
                    <span className="text-muted">Deleted monitor</span>
                  ))}
              </div>
              <p className="mt-1 text-sm text-muted">
                Cause: <span className="text-ink">{describeError(incident.cause)}</span>
                {incident.lastError !== incident.cause && (
                  <> · latest: {describeError(incident.lastError)}</>
                )}
                {' · '}
                {incident.failedChecks} failed check{incident.failedChecks === 1 ? '' : 's'}
              </p>
            </div>
            <div className="text-right text-sm">
              <p className="tabular font-medium text-ink">
                {incident.isOpen ? 'for ' : ''}
                {formatDuration(duration)}
              </p>
              <p className="text-xs text-muted" title={formatDateTime(incident.startedAt)}>
                started {timeAgo(incident.startedAt, now)}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
