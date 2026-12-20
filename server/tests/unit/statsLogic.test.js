import { describe, expect, it } from 'vitest';
import {
  bucketStart,
  buildSeries,
  downtimeInRange,
  round,
  summarize,
  uptimePct,
} from '../../src/modules/stats/stats.logic.js';

const HOUR = 3600_000;

describe('stats helpers', () => {
  it('rounds and treats missing values as null', () => {
    expect(round(12.3456, 2)).toBe(12.35);
    expect(round(99.5)).toBe(100);
    expect(round(null)).toBeNull();
    expect(round(undefined)).toBeNull();
  });

  it('computes uptime percentage with two decimals, null when there is no data', () => {
    expect(uptimePct(2, 3)).toBe(66.67);
    expect(uptimePct(10, 10)).toBe(100);
    expect(uptimePct(0, 0)).toBeNull();
  });

  it('summarises an empty range without dividing by zero', () => {
    expect(summarize(undefined)).toEqual({
      totalChecks: 0,
      upChecks: 0,
      uptimePct: null,
      avgMs: null,
      minMs: null,
      maxMs: null,
    });
  });

  it('aligns bucket starts to the bucket size', () => {
    expect(bucketStart(Date.UTC(2026, 0, 1, 7, 42), 6 * HOUR)).toBe(Date.UTC(2026, 0, 1, 6));
  });
});

describe('buildSeries', () => {
  it('fills hours with no checks so gaps stay visible', () => {
    const from = Date.UTC(2026, 0, 1, 0, 30);
    const to = Date.UTC(2026, 0, 1, 3, 10);
    const rows = [{ _id: new Date(Date.UTC(2026, 0, 1, 1)), total: 4, up: 3, avgMs: 120.4 }];

    expect(buildSeries(rows, { from, to, bucketMs: HOUR })).toEqual([
      { t: '2026-01-01T00:00:00.000Z', checks: 0, uptimePct: null, avgMs: null },
      { t: '2026-01-01T01:00:00.000Z', checks: 4, uptimePct: 75, avgMs: 120 },
      { t: '2026-01-01T02:00:00.000Z', checks: 0, uptimePct: null, avgMs: null },
      { t: '2026-01-01T03:00:00.000Z', checks: 0, uptimePct: null, avgMs: null },
    ]);
  });
});

describe('downtimeInRange', () => {
  const from = 1_000;
  const to = 10_000;

  it('clips incidents to the range and counts open ones until now', () => {
    const incidents = [
      { startedAt: 0, resolvedAt: 2_000 }, // started before range: 1000 counted
      { startedAt: 4_000, resolvedAt: 5_000 }, // fully inside: 1000
      { startedAt: 9_000, resolvedAt: null }, // still open: 1000 until `to`
    ];
    expect(downtimeInRange(incidents, { from, to })).toBe(3_000);
  });

  it('is zero with no incidents', () => {
    expect(downtimeInRange([], { from, to })).toBe(0);
  });
});
