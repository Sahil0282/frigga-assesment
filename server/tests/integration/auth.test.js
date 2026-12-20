import { describe, expect, it } from 'vitest';
import { agent, api, loggedInAgent, testUser } from '../helpers.js';

const cookieOf = (res) => (res.headers['set-cookie'] ?? []).find((c) => c.startsWith('pc_token='));

describe('POST /api/auth/register', () => {
  it('creates the account, sets an httpOnly cookie and never returns the password', async () => {
    const res = await api().post('/api/auth/register').send(testUser);

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ name: testUser.name, email: testUser.email });
    expect(res.body.user.id).toBeTypeOf('string');
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);

    const cookie = cookieOf(res);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  it('normalises email case and rejects a duplicate with 409', async () => {
    await api().post('/api/auth/register').send(testUser);
    const res = await api()
      .post('/api/auth/register')
      .send({ ...testUser, email: '  ASHA@Example.com ' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('returns field-level validation errors', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ name: '', email: 'not-an-email', password: 'short' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const paths = res.body.error.details.map((d) => d.path).sort();
    expect(paths).toEqual(['email', 'name', 'password']);
  });
});

describe('POST /api/auth/login', () => {
  it('logs in with the right password', async () => {
    await api().post('/api/auth/register').send(testUser);
    const res = await api()
      .post('/api/auth/login')
      .send({ email: testUser.email, password: testUser.password });

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(testUser.email);
    expect(cookieOf(res)).toBeDefined();
  });

  it('gives the same 401 for a wrong password and an unknown email', async () => {
    await api().post('/api/auth/register').send(testUser);

    const wrongPassword = await api()
      .post('/api/auth/login')
      .send({ email: testUser.email, password: 'nope-nope-nope' });
    const unknownEmail = await api()
      .post('/api/auth/login')
      .send({ email: 'ghost@example.com', password: testUser.password });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');
  });
});

describe('session: /me and /logout', () => {
  it('returns the current user for a logged-in session', async () => {
    const { session, user } = await loggedInAgent();
    const res = await session.get('/api/auth/me');

    expect(res.status).toBe(200);
    expect(res.body.user).toEqual(user);
  });

  it('rejects requests without a cookie', async () => {
    const res = await api().get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects a tampered token', async () => {
    const res = await api()
      .get('/api/auth/me')
      .set('Cookie', 'pc_token=eyJhbGciOiJIUzI1NiJ9.e30.bad');
    expect(res.status).toBe(401);
  });

  it('logout clears the cookie so the session ends', async () => {
    const { session } = await loggedInAgent();

    const out = await session.post('/api/auth/logout');
    expect(out.status).toBe(204);

    const res = await session.get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('rejects a valid token whose user no longer exists', async () => {
    const session = agent();
    await session.post('/api/auth/register').send(testUser);
    const { User } = await import('../../src/modules/users/user.model.js');
    await User.deleteMany({});

    const res = await session.get('/api/auth/me');
    expect(res.status).toBe(401);
  });
});
