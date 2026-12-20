import { formatMs, formatPct } from '../../utils/format.js';

function Tile({ label, value, tone = 'text-ink', sub }) {
  return (
    <div className="rounded-xl border border-line bg-white px-5 py-4">
      <p className="text-xs font-medium tracking-wide text-muted uppercase">{label}</p>
      <p className={`tabular mt-1.5 text-2xl font-semibold tracking-tight ${tone}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
    </div>
  );
}

export function SummaryTiles({ summary }) {
  const { monitors, openIncidents, last24h } = summary;
  const active = monitors.total - monitors.paused;
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Tile
        label="Up"
        value={`${monitors.up}/${active}`}
        tone={monitors.up === active && active > 0 ? 'text-up' : 'text-ink'}
        sub={monitors.paused ? `${monitors.paused} paused` : 'active monitors'}
      />
      <Tile
        label="Down"
        value={monitors.down}
        tone={monitors.down ? 'text-down' : 'text-ink'}
        sub={monitors.degraded ? `${monitors.degraded} degraded` : 'right now'}
      />
      <Tile
        label="Open incidents"
        value={openIncidents}
        tone={openIncidents ? 'text-down' : 'text-ink'}
        sub="ongoing outages"
      />
      <Tile
        label="Uptime 24h"
        value={formatPct(last24h.uptimePct)}
        sub={`avg ${formatMs(last24h.avgMs)} · ${last24h.totalChecks} checks`}
      />
    </div>
  );
}
