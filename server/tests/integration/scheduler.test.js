import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFlakyTarget } from '../../../scripts/flaky-target.js';
import { createScheduler } from '../../src/worker/scheduler.js';
import { Check } from '../../src/modules/checks/check.model.js';
import { Monitor } from '../../src/modules/monitors/monitor.model.js';
import { createMonitorDoc } from '../factories.js';

// Real HTTP against a local server, so private targets are allowed for these tests only.
const checkOptions = { allowPrivate: true };
const target = createFlakyTarget();
let base;

beforeAll(async () => {
  const port = await target.listen(0);
  base = `http://127.0.0.1:${port}`;
});
afterAll(() => target.close());

describe('scheduler', () => {
  it('checks a due monitor, records the result and schedules the next run', async () => {
    const monitor = await createMonitorDoc({ url: `${base}/up`, intervalSec: 60 });
    const scheduler = createScheduler({ concurrency: 5, checkOptions });

    const before = Date.now();
    expect(await scheduler.tick()).toBe(1);
    await scheduler.drain();

    const checks = await Check.find({ monitor: monitor._id });
    expect(checks).toHaveLength(1);
    expect(checks[0]).toMatchObject({ ok: true, statusCode: 200, error: null });

    const fresh = await Monitor.findById(monitor._id);
    expect(fresh.status).toBe('up');
    expect(fresh.lastResponseMs).toBeGreaterThanOrEqual(0);
    expect(fresh.lockedUntil.getTime()).toBe(0);
    // next run is one interval from when it was claimed
    expect(fresh.nextCheckAt.getTime()).toBeGreaterThanOrEqual(before + 59_000);
  });

  it('skips paused monitors and monitors that are not due yet', async () => {
    await createMonitorDoc({ url: `${base}/up`, isPaused: true });
    await createMonitorDoc({ url: `${base}/up`, nextCheckAt: new Date(Date.now() + 60_000) });
    const scheduler = createScheduler({ checkOptions });

    expect(await scheduler.tick()).toBe(0);
    expect(await Check.countDocuments()).toBe(0);
  });

  it('never runs the same monitor twice at once, even with overlapping ticks', async () => {
    const monitor = await createMonitorDoc({
      url: `${base}/slow?ms=600`,
      intervalSec: 30,
      timeoutMs: 5000,
    });
    const schedulerA = createScheduler({ checkOptions });
    const schedulerB = createScheduler({ checkOptions }); // like a second worker process

    // pretend the monitor is due again while the first check is still running
    expect(await schedulerA.tick()).toBe(1);
    await Monitor.updateOne({ _id: monitor._id }, { nextCheckAt: new Date(Date.now() - 1000) });
    expect(await schedulerB.tick()).toBe(0);

    await schedulerA.drain();
    expect(await Check.countDocuments({ monitor: monitor._id })).toBe(1);
  });

  it('respects the concurrency limit', async () => {
    for (let i = 0; i < 4; i += 1) {
      await createMonitorDoc({ url: `${base}/slow?ms=300`, timeoutMs: 5000 });
    }
    const scheduler = createScheduler({ concurrency: 2, checkOptions });

    expect(await scheduler.tick()).toBe(2);
    expect(scheduler.inFlight).toBe(2);
    await scheduler.drain();
    expect(await scheduler.tick()).toBe(2);
    await scheduler.drain();
    expect(await Check.countDocuments()).toBe(4);
  });

  it('records timeouts and refused connections as failures', async () => {
    const slow = await createMonitorDoc({ url: `${base}/slow?ms=3000`, timeoutMs: 1000 });
    // grab a free port, then close it so nothing is listening there
    const probe = createFlakyTarget();
    const closedPort = await probe.listen(0);
    await probe.close();
    const closed = await createMonitorDoc({ url: `http://127.0.0.1:${closedPort}/` });
    const scheduler = createScheduler({ checkOptions });

    await scheduler.tick();
    await scheduler.drain();

    const [slowCheck] = await Check.find({ monitor: slow._id });
    const [closedCheck] = await Check.find({ monitor: closed._id });
    expect(slowCheck).toMatchObject({ ok: false, error: 'TIMEOUT', statusCode: null });
    expect(closedCheck).toMatchObject({ ok: false, error: 'CONNECTION_REFUSED' });
  });

  it('stores nothing if the monitor is deleted while its check runs', async () => {
    const monitor = await createMonitorDoc({ url: `${base}/slow?ms=300`, timeoutMs: 5000 });
    const scheduler = createScheduler({ checkOptions });

    await scheduler.tick();
    await Monitor.deleteOne({ _id: monitor._id });
    await scheduler.drain();

    expect(await Check.countDocuments()).toBe(0);
  });

  it('stop() waits for in-flight checks to be recorded', async () => {
    await createMonitorDoc({ url: `${base}/slow?ms=300`, timeoutMs: 5000 });
    const scheduler = createScheduler({ tickMs: 60_000, checkOptions });

    scheduler.start();
    await new Promise((resolve) => setTimeout(resolve, 50));
    await scheduler.stop();

    expect(await Check.countDocuments()).toBe(1);
  });
});
