import { useState } from 'react';
import { Section } from '../ui/Section.jsx';
import { SegmentedControl } from '../ui/SegmentedControl.jsx';
import { ErrorState, Spinner } from '../ui/States.jsx';
import { LatencyChart } from '../charts/LatencyChart.jsx';
import { UptimeBar } from '../charts/UptimeBar.jsx';
import { useMonitorStats } from '../../hooks/queries.js';
import { formatDuration, formatMs, formatPct } from '../../utils/format.js';

const RANGES = [
  { value: '24h', label: '24 hours' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
];

function Stat({ label, value, sub }) {
  return (
    <div>
      <p className="text-xs font-medium tracking-wide text-muted uppercase">{label}</p>
      <p className="tabular mt-1 text-xl font-semibold tracking-tight">{value}</p>
      {sub && <p className="text-xs text-muted">{sub}</p>}
    </div>
  );
}

function Caption({ children }) {
  return <p className="mb-2 text-xs font-medium tracking-wide text-muted uppercase">{children}</p>;
}

/** Uptime, latency and downtime for one monitor over a selectable range. */
export function StatsOverview({ monitorId }) {
  const [range, setRange] = useState('24h');
  const stats = useMonitorStats(monitorId, range);

  let body;
  if (stats.isPending) body = <Spinner label="Loading stats" />;
  else if (stats.isError) body = <ErrorState error={stats.error} onRetry={stats.refetch} />;
  else {
    const { summary, incidents, series } = stats.data;
    body = (
      // dim the old numbers while a newly selected range loads
      <div
        className={`space-y-6 transition-opacity ${stats.isPlaceholderData ? 'opacity-60' : ''}`}
      >
        <div className="grid grid-cols-2 gap-5 md:grid-cols-4">
          <Stat
            label="Uptime"
            value={formatPct(summary.uptimePct)}
            sub={`${summary.upChecks}/${summary.totalChecks} checks passed`}
          />
          <Stat
            label="Avg response"
            value={formatMs(summary.avgMs)}
            sub={`min ${formatMs(summary.minMs)}`}
          />
          <Stat label="Slowest" value={formatMs(summary.maxMs)} sub="single check" />
          <Stat
            label="Incidents"
            value={incidents.count}
            sub={`${formatDuration(incidents.downtimeMs)} downtime`}
          />
        </div>
        <div>
          <Caption>Uptime</Caption>
          <UptimeBar series={series} />
        </div>
        <div>
          <Caption>Average response time</Caption>
          <LatencyChart series={series} range={range} />
        </div>
      </div>
    );
  }

  return (
    <Section
      title="Overview"
      action={
        <SegmentedControl options={RANGES} value={range} onChange={setRange} label="Time range" />
      }
    >
      {body}
    </Section>
  );
}
