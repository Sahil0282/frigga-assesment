import { describe, expect, it } from 'vitest';
import { Check } from '../../src/modules/checks/check.model.js';
import { Incident } from '../../src/modules/incidents/incident.model.js';
import { Monitor } from '../../src/modules/monitors/monitor.model.js';
import { loggedInAgent } from '../helpers.js';

const MIN = 60_000;
const HOUR = 60 * MIN;

async function seed() {
  const { session, user } = await loggedInAgent();
  const { body } = await session
    .post('/api/monitors')
    .send({ name: 'API', url: 'https://api.example.com' });
  const id = body.monitor.id;
  const now = Date.now();

  const checks = [
    // last 24h: 3 up (100, 200, 300 ms) + 1 down without timing
    { minutesAgo: 10, ok: true, responseMs: 100 },
    { minutesAgo: 20, ok: true, responseMs: 200 },
    { minutesAgo: 30, ok: false, responseMs: null, error: 'TIMEOUT' },
    { minutesAgo: 5 * 60, ok: true, responseMs: 300 },
    // 3 days ago: only inside the 7d range
    { minutesAgo: 3 * 24 * 60, ok: false, responseMs: null, error: 'DNS_FAILURE' },
  ];
  await Check.insertMany(
    checks.map((c) => ({
      monitor: id,
      owner: user.id,
      checkedAt: new Date(now - c.minutesAgo * MIN),
      ok: c.ok,
      statusCode: c.ok ? 200 : null,
      responseMs: c.responseMs,
      error: c.error ?? null,
    })),
  );
  return { session, user, id, now };
}

describe('GET /api/monitors/:id/stats', () => {
  it('summarises the last 24 hours', async () => {
    const { session, id } = await seed();
    const res = await session.get(`/api/monitors/${id}/stats`);

    expect(res.status).toBe(200);
    expect(res.body.range).toBe('24h');
    expect(res.body.summary).toEqual({
      totalChecks: 4,
      upChecks: 3,
      uptimePct: 75,
      avgMs: 200, // the failed check has no timing and is left out of the average
      minMs: 100,
      maxMs: 300,
    });
  });

  it('returns an hourly series that covers the whole range', async () => {
    const { session, id } = await seed();
    const { body } = await session.get(`/api/monitors/${id}/stats?range=24h`);

    expect(body.series.length).toBeGreaterThanOrEqual(24);
    expect(body.series.reduce((sum, b) => sum + b.checks, 0)).toBe(4);
    const filled = body.series.filter((b) => b.checks > 0);
    expect(filled.every((b) => b.uptimePct !== null)).toBe(true);
    expect(body.series.filter((b) => b.checks === 0).every((b) => b.avgMs === null)).toBe(true);
  });

  it('wider ranges include older checks', async () => {
    const { session, id } = await seed();
    const { body } = await session.get(`/api/monitors/${id}/stats?range=7d`);

    expect(body.summary.totalChecks).toBe(5);
    expect(body.summary.uptimePct).toBe(60);
    expect(body.bucketMs).toBe(6 * HOUR);
  });

  it('reports incidents and downtime overlapping the range', async () => {
    const { session, user, id, now } = await seed();
    await Incident.create([
      {
        monitor: id,
        owner: user.id,
        isOpen: false,
        startedAt: new Date(now - 2 * HOUR),
        resolvedAt: new Date(now - 2 * HOUR + 15 * MIN),
        durationMs: 15 * MIN,
        cause: 'TIMEOUT',
        lastError: 'TIMEOUT',
      },
      {
        monitor: id,
        owner: user.id,
        isOpen: false,
        startedAt: new Date(now - 10 * 24 * HOUR), // long before the range
        resolvedAt: new Date(now - 10 * 24 * HOUR + MIN),
        cause: 'TIMEOUT',
        lastError: 'TIMEOUT',
      },
    ]);

    const { body } = await session.get(`/api/monitors/${id}/stats`);
    expect(body.incidents).toEqual({ count: 1, downtimeMs: 15 * MIN });
  });

  it('handles a monitor with no checks yet', async () => {
    const { session } = await loggedInAgent();
    const { body: created } = await session
      .post('/api/monitors')
      .send({ name: 'New', url: 'https://new.example.com' });
    const { body } = await session.get(`/api/monitors/${created.monitor.id}/stats`);

    expect(body.summary.uptimePct).toBeNull();
    expect(body.series.every((b) => b.checks === 0)).toBe(true);
  });

  it("rejects unknown ranges and other users' monitors", async () => {
    const { session, id } = await seed();
    expect((await session.get(`/api/monitors/${id}/stats?range=1y`)).status).toBe(400);

    const { session: other } = await loggedInAgent({ email: 'other@example.com' });
    expect((await other.get(`/api/monitors/${id}/stats`)).status).toBe(404);
  });
});

describe('GET /api/dashboard/summary', () => {
  it('counts monitors by state, open incidents and 24h uptime', async () => {
    const { session, user, id } = await seed();
    const { body: second } = await session
      .post('/api/monitors')
      .send({ name: 'Web', url: 'https://web.example.com' });
    const { body: third } = await session
      .post('/api/monitors')
      .send({ name: 'Docs', url: 'https://docs.example.com' });
    await Monitor.updateOne({ _id: id }, { status: 'up' });
    await Monitor.updateOne({ _id: second.monitor.id }, { status: 'down' });
    await Monitor.updateOne({ _id: third.monitor.id }, { isPaused: true, status: 'up' });
    await Incident.create({
      monitor: second.monitor.id,
      owner: user.id,
      startedAt: new Date(),
      cause: 'TIMEOUT',
      lastError: 'TIMEOUT',
    });

    const res = await session.get('/api/dashboard/summary');
    expect(res.status).toBe(200);
    expect(res.body.monitors).toEqual({
      total: 3,
      up: 1,
      degraded: 0,
      down: 1,
      unknown: 0,
      paused: 1,
    });
    expect(res.body.openIncidents).toBe(1);
    expect(res.body.last24h).toMatchObject({ totalChecks: 4, uptimePct: 75, avgMs: 200 });
    expect(res.body.monitorUptime24h[id]).toEqual({ checks: 4, uptimePct: 75, avgMs: 200 });
  });

  it("doesn't mix in other users' data", async () => {
    await seed();
    const { session: other } = await loggedInAgent({ email: 'other@example.com' });
    const { body } = await other.get('/api/dashboard/summary');

    expect(body.monitors.total).toBe(0);
    expect(body.last24h.totalChecks).toBe(0);
    expect(body.monitorUptime24h).toEqual({});
  });
});
