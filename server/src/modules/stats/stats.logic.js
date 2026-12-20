const HOUR = 3600 * 1000;

/** Supported time ranges and the bucket size used to chart each one. */
export const RANGES = {
  '24h': { durationMs: 24 * HOUR, bucketMs: HOUR },
  '7d': { durationMs: 7 * 24 * HOUR, bucketMs: 6 * HOUR },
  '30d': { durationMs: 30 * 24 * HOUR, bucketMs: 24 * HOUR },
};

export const round = (value, digits = 0) => {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

export const bucketStart = (time, bucketMs) => Math.floor(time / bucketMs) * bucketMs;

export function uptimePct(up, total) {
  return total > 0 ? round((up / total) * 100, 2) : null;
}

/** Shapes the aggregation's summary row ({ total, up, avgMs, minMs, maxMs } or undefined). */
export function summarize(row) {
  const total = row?.total ?? 0;
  const up = row?.up ?? 0;
  return {
    totalChecks: total,
    upChecks: up,
    uptimePct: uptimePct(up, total),
    avgMs: round(row?.avgMs),
    minMs: row?.minMs ?? null,
    maxMs: row?.maxMs ?? null,
  };
}

/**
 * Turns sparse aggregation buckets into a continuous series from `from` to `to`,
 * so the chart shows gaps (no data) instead of joining distant points.
 */
export function buildSeries(rows, { from, to, bucketMs }) {
  const byStart = new Map(rows.map((row) => [new Date(row._id).getTime(), row]));
  const series = [];
  for (let t = bucketStart(from, bucketMs); t <= to; t += bucketMs) {
    const row = byStart.get(t);
    series.push({
      t: new Date(t).toISOString(),
      checks: row?.total ?? 0,
      uptimePct: row ? uptimePct(row.up, row.total) : null,
      avgMs: row ? round(row.avgMs) : null,
    });
  }
  return series;
}

/** Total downtime inside [from, to], counting open incidents up to `to`. */
export function downtimeInRange(incidents, { from, to }) {
  return incidents.reduce((sum, incident) => {
    const start = Math.max(new Date(incident.startedAt).getTime(), from);
    const end = Math.min(incident.resolvedAt ? new Date(incident.resolvedAt).getTime() : to, to);
    return sum + Math.max(0, end - start);
  }, 0);
}
