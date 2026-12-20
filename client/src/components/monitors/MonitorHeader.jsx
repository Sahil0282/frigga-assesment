import { Link } from 'react-router';
import { Button } from '../ui/Button.jsx';
import { StatusBadge } from '../ui/StatusBadge.jsx';
import { displayStatus, formatInterval, timeAgo } from '../../utils/format.js';

/** Monitor name, status, target and the action buttons. */
export function MonitorHeader({
  monitor,
  onCheckNow,
  checking,
  onTogglePause,
  pausing,
  onEdit,
  onDelete,
}) {
  return (
    <div>
      <Link to="/" className="text-sm text-muted hover:text-ink">
        ← All monitors
      </Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{monitor.name}</h1>
            <StatusBadge status={displayStatus(monitor)} />
          </div>
          <p className="mt-1 text-sm text-muted">
            <a
              href={monitor.url}
              target="_blank"
              rel="noreferrer"
              className="font-mono text-xs hover:text-ink hover:underline"
            >
              {monitor.method} {monitor.url}
            </a>
            <span className="mx-1.5 text-slate-300">·</span>
            every {formatInterval(monitor.intervalSec)}
            <span className="mx-1.5 text-slate-300">·</span>
            last checked {timeAgo(monitor.lastCheckedAt)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" loading={checking} onClick={onCheckNow}>
            Check now
          </Button>
          <Button variant="secondary" size="sm" loading={pausing} onClick={onTogglePause}>
            {monitor.isPaused ? 'Resume' : 'Pause'}
          </Button>
          <Button variant="secondary" size="sm" onClick={onEdit}>
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-down hover:bg-down-soft hover:text-down"
            onClick={onDelete}
          >
            Delete
          </Button>
        </div>
      </div>
    </div>
  );
}
