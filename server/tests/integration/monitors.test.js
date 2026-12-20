import { describe, expect, it } from 'vitest';
import { api, loggedInAgent } from '../helpers.js';

const validMonitor = { name: 'Marketing site', url: 'https://example.com' };
const otherUser = { name: 'Ben', email: 'ben@example.com', password: 'ben-password-1' };

describe('monitors CRUD', () => {
  it('requires authentication', async () => {
    const res = await api().get('/api/monitors');
    expect(res.status).toBe(401);
  });

  it('creates a monitor with sensible defaults', async () => {
    const { session } = await loggedInAgent();
    const res = await session.post('/api/monitors').send(validMonitor);

    expect(res.status).toBe(201);
    expect(res.body.monitor).toMatchObject({
      name: 'Marketing site',
      url: 'https://example.com',
      method: 'GET',
      intervalSec: 60,
      timeoutMs: 10000,
      expectedStatus: { min: 200, max: 399 },
      failureThreshold: 2,
      isPaused: false,
      status: 'unknown',
    });
    expect(res.body.monitor.id).toBeTypeOf('string');
    expect(res.body.monitor).not.toHaveProperty('lockedUntil');
    expect(res.body.monitor).not.toHaveProperty('_id');
  });

  it('lists, reads, updates and deletes', async () => {
    const { session } = await loggedInAgent();
    const { body } = await session.post('/api/monitors').send(validMonitor);
    const id = body.monitor.id;

    const list = await session.get('/api/monitors');
    expect(list.body.monitors).toHaveLength(1);

    const one = await session.get(`/api/monitors/${id}`);
    expect(one.body.monitor.name).toBe('Marketing site');

    const updated = await session
      .patch(`/api/monitors/${id}`)
      .send({ name: 'Website', intervalSec: 120 });
    expect(updated.status).toBe(200);
    expect(updated.body.monitor).toMatchObject({ name: 'Website', intervalSec: 120 });

    const del = await session.delete(`/api/monitors/${id}`);
    expect(del.status).toBe(204);
    expect((await session.get(`/api/monitors/${id}`)).status).toBe(404);
  });

  it('pauses and resumes', async () => {
    const { session } = await loggedInAgent();
    const { body } = await session.post('/api/monitors').send(validMonitor);

    const paused = await session.post(`/api/monitors/${body.monitor.id}/pause`);
    expect(paused.body.monitor.isPaused).toBe(true);

    const resumed = await session.post(`/api/monitors/${body.monitor.id}/resume`);
    expect(resumed.body.monitor.isPaused).toBe(false);
  });

  it('resets live status when the target URL changes', async () => {
    const { session } = await loggedInAgent();
    const { body } = await session.post('/api/monitors').send(validMonitor);
    const { Monitor } = await import('../../src/modules/monitors/monitor.model.js');
    await Monitor.updateOne({ _id: body.monitor.id }, { status: 'down', consecutiveFailures: 4 });

    const res = await session
      .patch(`/api/monitors/${body.monitor.id}`)
      .send({ url: 'https://example.org/health' });
    expect(res.body.monitor).toMatchObject({ status: 'unknown', consecutiveFailures: 0 });
  });
});

describe('monitor validation', () => {
  it.each([
    [{ ...validMonitor, url: 'ftp://example.com' }, 'url'],
    [{ ...validMonitor, url: 'not a url' }, 'url'],
    [{ ...validMonitor, url: 'https://user:pass@example.com' }, 'url'],
    [{ ...validMonitor, name: '   ' }, 'name'],
    [{ ...validMonitor, intervalSec: 5 }, 'intervalSec'],
    [{ ...validMonitor, method: 'POST' }, 'method'],
    [{ ...validMonitor, expectedStatus: { min: 500, max: 200 } }, 'expectedStatus.min'],
    [{ ...validMonitor, intervalSec: 30, timeoutMs: 30000 }, 'timeoutMs'],
    [{ ...validMonitor, owner: 'someone-else' }, ''],
  ])('rejects %j (field: %s)', async (payload, field) => {
    const { session } = await loggedInAgent();
    const res = await session.post('/api/monitors').send(payload);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d) => d.path)).toContain(field);
  });

  it('rejects an update that makes the timeout longer than the interval', async () => {
    const { session } = await loggedInAgent();
    const { body } = await session.post('/api/monitors').send({ ...validMonitor, intervalSec: 60 });

    const res = await session
      .patch(`/api/monitors/${body.monitor.id}`)
      .send({ intervalSec: 30, timeoutMs: 30000 });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].path).toBe('timeoutMs');
  });

  it('rejects an empty update and a malformed id', async () => {
    const { session } = await loggedInAgent();
    const { body } = await session.post('/api/monitors').send(validMonitor);

    expect((await session.patch(`/api/monitors/${body.monitor.id}`).send({})).status).toBe(400);
    const bad = await session.get('/api/monitors/not-an-id');
    expect(bad.status).toBe(400);
    expect(bad.body.error.details[0]).toEqual({ path: 'id', message: 'Invalid id' });
  });
});

describe('SSRF protection', () => {
  it.each([
    'http://localhost:27017',
    'http://127.0.0.1/admin',
    'http://169.254.169.254/latest/meta-data',
    'http://metadata.internal.test',
    'http://10.0.0.8',
  ])('refuses to monitor %s', async (url) => {
    const { session } = await loggedInAgent();
    const res = await session.post('/api/monitors').send({ name: 'sneaky', url });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('UNSAFE_URL');
  });

  it('also checks the URL on update', async () => {
    const { session } = await loggedInAgent();
    const { body } = await session.post('/api/monitors').send(validMonitor);

    const res = await session
      .patch(`/api/monitors/${body.monitor.id}`)
      .send({ url: 'http://127.0.0.1' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('UNSAFE_URL');
  });
});

describe('ownership and limits', () => {
  it("hides other users' monitors (404, not 403)", async () => {
    const { session: alice } = await loggedInAgent();
    const { session: ben } = await loggedInAgent(otherUser);
    const { body } = await alice.post('/api/monitors').send(validMonitor);
    const id = body.monitor.id;

    expect((await ben.get('/api/monitors')).body.monitors).toHaveLength(0);
    expect((await ben.get(`/api/monitors/${id}`)).status).toBe(404);
    expect((await ben.patch(`/api/monitors/${id}`).send({ name: 'mine now' })).status).toBe(404);
    expect((await ben.post(`/api/monitors/${id}/pause`)).status).toBe(404);
    expect((await ben.delete(`/api/monitors/${id}`)).status).toBe(404);

    const stillThere = await alice.get(`/api/monitors/${id}`);
    expect(stillThere.body.monitor.name).toBe('Marketing site');
  });

  it('enforces the per-user monitor limit', async () => {
    const { session, user } = await loggedInAgent();
    const { Monitor } = await import('../../src/modules/monitors/monitor.model.js');
    await Monitor.insertMany(
      Array.from({ length: 20 }, (_, i) => ({
        owner: user.id,
        name: `m${i}`,
        url: 'https://example.com',
        intervalSec: 60,
        timeoutMs: 5000,
      })),
    );

    const res = await session.post('/api/monitors').send(validMonitor);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('MONITOR_LIMIT_REACHED');
  });
});

describe('unresolvable hosts', () => {
  it('rejects a URL whose host does not resolve', async () => {
    const { session } = await loggedInAgent();
    const res = await session
      .post('/api/monitors')
      .send({ name: 'typo', url: 'https://exmaple.invalid' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('UNREACHABLE_URL');
  });
});
