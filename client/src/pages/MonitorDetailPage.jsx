import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Button } from '../components/ui/Button.jsx';
import { Modal } from '../components/ui/Modal.jsx';
import { StatusBadge } from '../components/ui/StatusBadge.jsx';
import { ErrorState, Spinner } from '../components/ui/States.jsx';
import { LatencyChart } from '../components/charts/LatencyChart.jsx';
import { UptimeBar } from '../components/charts/UptimeBar.jsx';
import { IncidentList } from '../components/incidents/IncidentList.jsx';
import { ChecksTable } from '../components/monitors/ChecksTable.jsx';
import { MonitorFormModal } from '../components/monitors/MonitorFormModal.jsx';
import {
  useCheckNow,
  useDeleteMonitor,
  useIncidents,
  useMonitor,
  useMonitorStats,
  usePauseMonitor,
} from '../hooks/queries.js';
import {
  describeError,
  displayStatus,
  formatDuration,
  formatInterval,
  formatMs,
  formatPct,
  timeAgo,
} from '../utils/format.js';
import { NotFoundPage } from './NotFoundPage.jsx';

const RANGES = [
  { key: '24h', label: '24 hours' },
  { key: '7d', label: '7 days' },
  { key: '30d', label: '30 days' },
];

function Section({ title, action, children, flush = false }) {
  return (
    <section className="overflow-hidden rounded-xl border border-line bg-white">
      <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {action}
      </div>
      <div className={flush ? '' : 'p-5'}>{children}</div>
    </section>
  );
}

function Stat({ label, value, sub }) {
  return (
    <div>
      <p className="text-xs font-medium tracking-wide text-muted uppercase">{label}</p>
      <p className="tabular mt-1 text-xl font-semibold tracking-tight">{value}</p>
      {sub && <p className="text-xs text-muted">{sub}</p>}
    </div>
  );
}

function RangeTabs({ value, onChange }) {
  return (
    <div
      className="inline-flex rounded-lg bg-slate-100 p-0.5"
      role="tablist"
      aria-label="Time range"
    >
      {RANGES.map((range) => (
        <button
          key={range.key}
          type="button"
          role="tab"
          aria-selected={value === range.key}
          onClick={() => onChange(range.key)}
          className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
            value === range.key ? 'bg-white text-ink shadow-xs' : 'text-muted hover:text-ink'
          }`}
        >
          {range.label}
        </button>
      ))}
    </div>
  );
}

function LastCheckBanner({ result }) {
  if (!result) return null;
  const { check } = result;
  return (
    <p
      role="status"
      className={`rounded-lg px-4 py-2.5 text-sm ${check.ok ? 'bg-up-soft text-up' : 'bg-down-soft text-down'}`}
    >
      {check.ok
        ? `Check passed: HTTP ${check.statusCode} in ${formatMs(check.responseMs)}.`
        : `Check failed: ${describeError(check.error, check.statusCode)}.`}
    </p>
  );
}

export function MonitorDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [range, setRange] = useState('24h');
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const monitorQuery = useMonitor(id);
  const stats = useMonitorStats(id, range);
  const incidents = useIncidents({ monitor: id, limit: 10 });
  const checkNow = useCheckNow(id);
  const pause = usePauseMonitor(id);
  const remove = useDeleteMonitor();

  if (monitorQuery.isPending) return <Spinner label="Loading monitor" />;
  if (monitorQuery.error?.status === 404 || monitorQuery.error?.status === 400)
    return <NotFoundPage />;
  if (monitorQuery.isError)
    return <ErrorState error={monitorQuery.error} onRetry={monitorQuery.refetch} />;

  const monitor = monitorQuery.data;
  const status = displayStatus(monitor);
  const actionError = checkNow.error ?? pause.error ?? remove.error;

  return (
    <div className="space-y-6">
      <div>
        <Link to="/" className="text-sm text-muted hover:text-ink">
          ← All monitors
        </Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="truncate text-2xl font-semibold tracking-tight">{monitor.name}</h1>
              <StatusBadge status={status} />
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
            <Button
              variant="secondary"
              size="sm"
              loading={checkNow.isPending}
              onClick={() => checkNow.mutate()}
            >
              Check now
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={pause.isPending}
              onClick={() => pause.mutate(!monitor.isPaused)}
            >
              {monitor.isPaused ? 'Resume' : 'Pause'}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
              Edit
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-down hover:bg-down-soft hover:text-down"
              onClick={() => setConfirmDelete(true)}
            >
              Delete
            </Button>
          </div>
        </div>
      </div>

      {actionError && (
        <p role="alert" className="rounded-lg bg-down-soft px-4 py-2.5 text-sm text-down">
          {actionError.message}
        </p>
      )}
      <LastCheckBanner result={checkNow.data} />

      <Section title="Overview" action={<RangeTabs value={range} onChange={setRange} />}>
        {stats.isPending ? (
          <Spinner label="Loading stats" />
        ) : stats.isError ? (
          <ErrorState error={stats.error} onRetry={stats.refetch} />
        ) : (
          <div
            className={`space-y-6 transition-opacity ${stats.isPlaceholderData ? 'opacity-60' : ''}`}
          >
            <div className="grid grid-cols-2 gap-5 md:grid-cols-4">
              <Stat
                label="Uptime"
                value={formatPct(stats.data.summary.uptimePct)}
                sub={`${stats.data.summary.upChecks}/${stats.data.summary.totalChecks} checks passed`}
              />
              <Stat
                label="Avg response"
                value={formatMs(stats.data.summary.avgMs)}
                sub={`min ${formatMs(stats.data.summary.minMs)}`}
              />
              <Stat label="Slowest" value={formatMs(stats.data.summary.maxMs)} sub="single check" />
              <Stat
                label="Incidents"
                value={stats.data.incidents.count}
                sub={`${formatDuration(stats.data.incidents.downtimeMs)} downtime`}
              />
            </div>
            <div>
              <p className="mb-2 text-xs font-medium tracking-wide text-muted uppercase">Uptime</p>
              <UptimeBar series={stats.data.series} />
            </div>
            <div>
              <p className="mb-2 text-xs font-medium tracking-wide text-muted uppercase">
                Average response time
              </p>
              <LatencyChart series={stats.data.series} range={range} />
            </div>
          </div>
        )}
      </Section>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <Section title="Recent checks" flush>
            <ChecksTable monitorId={id} />
          </Section>
        </div>
        <div className="lg:col-span-2">
          <Section title="Incidents" flush>
            {incidents.isPending ? (
              <Spinner label="Loading incidents" />
            ) : incidents.isError ? (
              <div className="p-5">
                <ErrorState error={incidents.error} onRetry={incidents.refetch} />
              </div>
            ) : incidents.data.length ? (
              <div className="[&>ul]:rounded-none [&>ul]:border-0">
                <IncidentList incidents={incidents.data} showMonitor={false} />
              </div>
            ) : (
              <p className="px-5 py-10 text-center text-sm text-muted">No incidents. Nice.</p>
            )}
          </Section>
        </div>
      </div>

      <MonitorFormModal open={editing} onClose={() => setEditing(false)} monitor={monitor} />

      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete monitor?"
        size="sm"
      >
        <p className="text-sm text-muted">
          <span className="font-medium text-ink">{monitor.name}</span> and all of its check history
          and incidents will be deleted. This can't be undone.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={remove.isPending}
            onClick={() => remove.mutate(id, { onSuccess: () => navigate('/', { replace: true }) })}
          >
            Delete monitor
          </Button>
        </div>
      </Modal>
    </div>
  );
}
