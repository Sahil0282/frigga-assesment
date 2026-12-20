import mongoose from 'mongoose';
import { Check } from '../checks/check.model.js';
import { Incident } from '../incidents/incident.model.js';
import { Monitor } from '../monitors/monitor.model.js';
import { getMonitor } from '../monitors/monitor.service.js';
import {
  RANGES,
  buildSeries,
  downtimeInRange,
  round,
  summarize,
  uptimePct,
} from './stats.logic.js';

const toObjectId = (id) => new mongoose.Types.ObjectId(id);

const summaryGroup = {
  _id: null,
  total: { $sum: 1 },
  up: { $sum: { $cond: ['$ok', 1, 0] } },
  avgMs: { $avg: '$responseMs' }, // $avg skips nulls (failed requests have no timing)
  minMs: { $min: '$responseMs' },
  maxMs: { $max: '$responseMs' },
};

/** Bucket start computed in epoch milliseconds, so it matches bucketStart() in JS exactly. */
function bucketExpression(bucketMs) {
  const ms = { $toLong: '$checkedAt' };
  return { $toDate: { $subtract: [ms, { $mod: [ms, bucketMs] }] } };
}

export async function monitorStats(ownerId, monitorId, rangeKey) {
  await getMonitor(ownerId, monitorId);
  const { durationMs, bucketMs } = RANGES[rangeKey];
  const to = Date.now();
  const from = to - durationMs;

  const [result] = await Check.aggregate([
    { $match: { monitor: toObjectId(monitorId), checkedAt: { $gte: new Date(from) } } },
    {
      $facet: {
        summary: [{ $group: summaryGroup }],
        series: [
          {
            $group: {
              _id: bucketExpression(bucketMs),
              total: { $sum: 1 },
              up: { $sum: { $cond: ['$ok', 1, 0] } },
              avgMs: { $avg: '$responseMs' },
            },
          },
          { $sort: { _id: 1 } },
        ],
      },
    },
  ]);

  // incidents that overlap the range: started before its end and not resolved before its start
  const incidents = await Incident.find({
    monitor: monitorId,
    startedAt: { $lte: new Date(to) },
    $or: [{ resolvedAt: null }, { resolvedAt: { $gte: new Date(from) } }],
  }).select('startedAt resolvedAt');

  return {
    range: rangeKey,
    from: new Date(from).toISOString(),
    to: new Date(to).toISOString(),
    bucketMs,
    summary: summarize(result.summary[0]),
    series: buildSeries(result.series, { from, to, bucketMs }),
    incidents: { count: incidents.length, downtimeMs: downtimeInRange(incidents, { from, to }) },
  };
}

/** Everything the dashboard header and monitor cards need, in one request. */
export async function dashboardSummary(ownerId) {
  const owner = toObjectId(ownerId);
  const since = new Date(Date.now() - RANGES['24h'].durationMs);

  const [statusCounts, openIncidents, [overall], perMonitor] = await Promise.all([
    Monitor.aggregate([
      { $match: { owner } },
      { $group: { _id: { $cond: ['$isPaused', 'paused', '$status'] }, count: { $sum: 1 } } },
    ]),
    Incident.countDocuments({ owner, isOpen: true }),
    Check.aggregate([{ $match: { owner, checkedAt: { $gte: since } } }, { $group: summaryGroup }]),
    Check.aggregate([
      { $match: { owner, checkedAt: { $gte: since } } },
      {
        $group: {
          _id: '$monitor',
          total: { $sum: 1 },
          up: { $sum: { $cond: ['$ok', 1, 0] } },
          avgMs: { $avg: '$responseMs' },
        },
      },
    ]),
  ]);

  const monitors = { total: 0, up: 0, degraded: 0, down: 0, unknown: 0, paused: 0 };
  for (const { _id, count } of statusCounts) {
    monitors[_id] = count;
    monitors.total += count;
  }

  const last24h = Object.fromEntries(
    perMonitor.map((row) => [
      row._id.toString(),
      { checks: row.total, uptimePct: uptimePct(row.up, row.total), avgMs: round(row.avgMs) },
    ]),
  );

  return {
    monitors,
    openIncidents,
    last24h: summarize(overall),
    monitorUptime24h: last24h,
  };
}
