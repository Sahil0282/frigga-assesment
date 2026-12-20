import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatMs, formatPct } from '../../utils/format.js';

function tickFormatter(range) {
  return (iso) => {
    const date = new Date(iso);
    return range === '24h'
      ? date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
      : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };
}

function ChartTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2 text-xs shadow-md">
      <p className="font-medium text-ink">{new Date(point.t).toLocaleString()}</p>
      {point.checks ? (
        <p className="tabular mt-1 text-muted">
          avg {formatMs(point.avgMs)} · {formatPct(point.uptimePct)} up · {point.checks} checks
        </p>
      ) : (
        <p className="mt-1 text-muted">No checks in this period</p>
      )}
    </div>
  );
}

/** Average response time per bucket. Gaps (no checks) stay gaps instead of being joined. */
export function LatencyChart({ series, range }) {
  const hasData = series.some((point) => point.avgMs !== null);
  if (!hasData) {
    return (
      <div className="flex h-56 items-center justify-center text-sm text-muted">
        No response-time data in this range yet.
      </div>
    );
  }

  return (
    <div className="h-56" role="img" aria-label="Average response time chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="latencyFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366f1" stopOpacity={0.25} />
              <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="t"
            tickFormatter={tickFormatter(range)}
            tick={{ fontSize: 11, fill: '#64748b' }}
            axisLine={false}
            tickLine={false}
            minTickGap={32}
          />
          <YAxis
            tickFormatter={(v) => `${v} ms`}
            tick={{ fontSize: 11, fill: '#64748b' }}
            axisLine={false}
            tickLine={false}
            width={60}
          />
          <Tooltip content={<ChartTooltip />} />
          <Area
            type="monotone"
            dataKey="avgMs"
            stroke="#6366f1"
            strokeWidth={2}
            fill="url(#latencyFill)"
            connectNulls={false}
            isAnimationActive={false}
            dot={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
