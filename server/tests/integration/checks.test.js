import { afterEach, describe, expect, it } from 'vitest';
import { httpClient } from '../../src/modules/checks/checker.js';
import { Check } from '../../src/modules/checks/check.model.js';
import { Monitor } from '../../src/modules/monitors/monitor.model.js';
import { loggedInAgent } from '../helpers.js';

const realFetch = httpClient.fetch;
afterEach(() => {
  httpClient.fetch = realFetch;
});

async function setup() {
  const { session, user } = await loggedInAgent();
  const { body } = await session
    .post('/api/monitors')
    .send({ name: 'API', url: 'https://api.example.com/health' });
  return { session, user, id: body.monitor.id };
}

describe('POST /api/monitors/:id/check', () => {
  it('runs a check immediately and returns it with the updated monitor', async () => {
    httpClient.fetch = async () => new Response('ok', { status: 200 });
    const { session, id } = await setup();

    const res = await session.post(`/api/monitors/${id}/check`);
    expect(res.status).toBe(200);
    expect(res.body.check).toMatchObject({ ok: true, statusCode: 200, monitor: id });
    expect(res.body.check).not.toHaveProperty('owner');
    expect(res.body.monitor).toMatchObject({ status: 'up', lastStatusCode: 200 });
  });

  it('returns 409 while another check of the same monitor is running', async () => {
    const { session, id } = await setup();
    await Monitor.updateOne({ _id: id }, { lockedUntil: new Date(Date.now() + 30_000) });

    const res = await session.post(`/api/monitors/${id}/check`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CHECK_IN_PROGRESS');
  });

  it("can't run checks on someone else's monitor", async () => {
    const { id } = await setup();
    const { session: other } = await loggedInAgent({ email: 'other@example.com' });
    expect((await other.post(`/api/monitors/${id}/check`)).status).toBe(404);
  });
});

describe('GET /api/monitors/:id/checks', () => {
  it('pages through history newest first', async () => {
    const { session, user, id } = await setup();
    const start = Date.now() - 10 * 60_000;
    await Check.insertMany(
      Array.from({ length: 5 }, (_, i) => ({
        monitor: id,
        owner: user.id,
        checkedAt: new Date(start + i * 60_000),
        ok: i !== 2,
        statusCode: i === 2 ? 500 : 200,
        responseMs: 100 + i,
      })),
    );

    const first = await session.get(`/api/monitors/${id}/checks?limit=2`);
    expect(first.status).toBe(200);
    expect(first.body.hasMore).toBe(true);
    expect(first.body.checks.map((c) => c.responseMs)).toEqual([104, 103]);

    const cursor = first.body.checks.at(-1).checkedAt;
    const second = await session.get(`/api/monitors/${id}/checks?limit=10&before=${cursor}`);
    expect(second.body.hasMore).toBe(false);
    expect(second.body.checks.map((c) => c.responseMs)).toEqual([102, 101, 100]);
  });

  it('validates query parameters', async () => {
    const { session, id } = await setup();
    const res = await session.get(`/api/monitors/${id}/checks?limit=1000`);
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].path).toBe('limit');
  });

  it('deleting a monitor deletes its check history', async () => {
    httpClient.fetch = async () => new Response('ok', { status: 200 });
    const { session, id } = await setup();
    await session.post(`/api/monitors/${id}/check`);
    expect(await Check.countDocuments({ monitor: id })).toBe(1);

    await session.delete(`/api/monitors/${id}`);
    expect(await Check.countDocuments({ monitor: id })).toBe(0);
  });
});
