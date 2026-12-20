import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { createFlakyTarget } from '../../../scripts/flaky-target.js';
import { createScheduler } from '../../src/worker/scheduler.js';
import { httpClient } from '../../src/modules/checks/checker.js';
import { Check } from '../../src/modules/checks/check.model.js';
import { Incident } from '../../src/modules/incidents/incident.model.js';
import { Monitor } from '../../src/modules/monitors/monitor.model.js';
import { createMonitorDoc } from '../factories.js';
import { loggedInAgent } from '../helpers.js';

const target = createFlakyTarget();
let base;
beforeAll(async () => {
  base = `http://127.0.0.1:${await target.listen(0)}`;
});
afterAll(() => target.close());
afterEach(() => {
  target.state.flakyUp = true;
});

/** Makes the monitor due and runs exactly one scheduled check on it. */
async function runOnce(scheduler, monitorId) {
  await Monitor.updateOne({ _id: monitorId }, { nextCheckAt: new Date(Date.now() - 1000) });
  await scheduler.tick();
  await scheduler.drain();
  return Monitor.findById(monitorId);
}

describe('incident lifecycle (real HTTP against a flaky server)', () => {
  it('opens after N consecutive failures, counts further failures and resolves on recovery', async () => {
    const monitor = await createMonitorDoc({ url: `${base}/flaky`, failureThreshold: 2 });
    const scheduler = createScheduler({ checkOptions: { allowPrivate: true } });

    expect((await runOnce(scheduler, monitor._id)).status).toBe('up');

    target.state.flakyUp = false;
    const afterFirstFailure = await runOnce(scheduler, monitor._id);
    expect(afterFirstFailure.status).toBe('degraded');
    expect(await Incident.countDocuments()).toBe(0);

    const afterSecondFailure = await runOnce(scheduler, monitor._id);
    expect(afterSecondFailure.status).toBe('down');
    const open = await Incident.findOne({ monitor: monitor._id });
    expect(open).toMatchObject({ isOpen: true, failedChecks: 2, cause: 'UNEXPECTED_STATUS' });

    // the outage started at the first failed check, not when the threshold was reached
    const firstFailure = await Check.findOne({ monitor: monitor._id, ok: false }).sort({
      checkedAt: 1,
    });
    expect(open.startedAt.getTime()).toBe(firstFailure.checkedAt.getTime());

    await runOnce(scheduler, monitor._id);
    expect((await Incident.findById(open._id)).failedChecks).toBe(3);
    expect(await Incident.countDocuments()).toBe(1);

    target.state.flakyUp = true;
    expect((await runOnce(scheduler, monitor._id)).status).toBe('up');
    const resolved = await Incident.findById(open._id);
    expect(resolved).toMatchObject({ isOpen: false, resolution: 'recovered' });
    expect(resolved.durationMs).toBe(resolved.resolvedAt - resolved.startedAt);
    expect(resolved.durationMs).toBeGreaterThan(0);
  });

  it('a second outage opens a new incident', async () => {
    const monitor = await createMonitorDoc({ url: `${base}/flaky`, failureThreshold: 1 });
    const scheduler = createScheduler({ checkOptions: { allowPrivate: true } });

    for (const up of [false, true, false]) {
      target.state.flakyUp = up;
      await runOnce(scheduler, monitor._id);
    }

    const incidents = await Incident.find({ monitor: monitor._id }).sort({ startedAt: 1 });
    expect(incidents.map((i) => i.isOpen)).toEqual([false, true]);
  });

  it('a second outage starts at the first failure of its own streak (threshold 2)', async () => {
    const monitor = await createMonitorDoc({ url: `${base}/flaky`, failureThreshold: 2 });
    const scheduler = createScheduler({ checkOptions: { allowPrivate: true } });

    // checks 1–5: fail, fail, recover, fail, fail
    for (const up of [false, false, true, false, false]) {
      target.state.flakyUp = up;
      await runOnce(scheduler, monitor._id);
    }

    const checks = await Check.find({ monitor: monitor._id }).sort({ checkedAt: 1 });
    const [first, second] = await Incident.find({ monitor: monitor._id }).sort({ startedAt: 1 });
    expect(first).toMatchObject({ isOpen: false, resolution: 'recovered' });
    expect(first.startedAt.getTime()).toBe(checks[0].checkedAt.getTime());
    expect(second).toMatchObject({ isOpen: true, failedChecks: 2 });
    // opened on check 5, but the outage began at check 4
    expect(second.startedAt.getTime()).toBe(checks[3].checkedAt.getTime());
  });

  it('the database refuses a second open incident for the same monitor', async () => {
    const doc = {
      monitor: new mongoose.Types.ObjectId(),
      owner: new mongoose.Types.ObjectId(),
      startedAt: new Date(),
      cause: 'TIMEOUT',
      lastError: 'TIMEOUT',
    };
    await Incident.create(doc);
    await expect(Incident.create(doc)).rejects.toMatchObject({ code: 11000 });
    // resolved incidents are not limited
    await Incident.create({ ...doc, isOpen: false, resolvedAt: new Date() });
    await Incident.create({ ...doc, isOpen: false, resolvedAt: new Date() });
  });
});

describe('GET /api/incidents', () => {
  const realFetch = httpClient.fetch;
  afterEach(() => {
    httpClient.fetch = realFetch;
  });

  async function monitorWithOutage(session, name) {
    httpClient.fetch = async () => new Response('down', { status: 502 });
    const { body } = await session
      .post('/api/monitors')
      .send({ name, url: `https://${name}.example.com`, failureThreshold: 1 });
    await session.post(`/api/monitors/${body.monitor.id}/check`);
    return body.monitor.id;
  }

  it('lists incidents with their monitor and filters by status and monitor', async () => {
    const { session } = await loggedInAgent();
    const apiId = await monitorWithOutage(session, 'api');
    const webId = await monitorWithOutage(session, 'web');

    httpClient.fetch = async () => new Response('ok', { status: 200 });
    await session.post(`/api/monitors/${webId}/check`); // web recovers

    const all = await session.get('/api/incidents');
    expect(all.status).toBe(200);
    expect(all.body.incidents).toHaveLength(2);
    expect(all.body.incidents[0]).not.toHaveProperty('owner');

    const open = await session.get('/api/incidents?status=open');
    expect(open.body.incidents).toHaveLength(1);
    expect(open.body.incidents[0]).toMatchObject({
      isOpen: true,
      cause: 'UNEXPECTED_STATUS',
      monitor: { id: apiId, name: 'api', url: 'https://api.example.com' },
    });

    const resolved = await session.get(`/api/incidents?status=resolved&monitor=${webId}`);
    expect(resolved.body.incidents).toHaveLength(1);
    expect(resolved.body.incidents[0].resolution).toBe('recovered');
  });

  it("only shows the user's own incidents", async () => {
    const { session: alice } = await loggedInAgent();
    await monitorWithOutage(alice, 'alice');
    const { session: ben } = await loggedInAgent({ email: 'ben@example.com' });

    expect((await ben.get('/api/incidents')).body.incidents).toHaveLength(0);
  });

  it('resolves the open incident when the monitored URL changes', async () => {
    const { session } = await loggedInAgent();
    const id = await monitorWithOutage(session, 'api');

    await session.patch(`/api/monitors/${id}`).send({ url: 'https://api-v2.example.com' });
    const [incident] = (await session.get('/api/incidents')).body.incidents;
    expect(incident).toMatchObject({ isOpen: false, resolution: 'monitor_changed' });
  });

  it('deleting a monitor deletes its incidents', async () => {
    const { session } = await loggedInAgent();
    const id = await monitorWithOutage(session, 'api');
    await session.delete(`/api/monitors/${id}`);
    expect(await Incident.countDocuments({ monitor: id })).toBe(0);
  });

  it('validates filters', async () => {
    const { session } = await loggedInAgent();
    const res = await session.get('/api/incidents?status=maybe&monitor=xyz');
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.path).sort()).toEqual(['monitor', 'status']);
  });
});
