import request from 'supertest';
import { createApp } from '../src/app.js';

export const app = createApp();
export const api = () => request(app);

/** Returns a supertest agent that keeps cookies, i.e. a logged-in browser session. */
export function agent() {
  return request.agent(app);
}

export const testUser = {
  name: 'Asha Verma',
  email: 'asha@example.com',
  password: 'correct-horse-9',
};

/** Registers a user and returns a cookie-keeping agent logged in as them. */
export async function loggedInAgent(overrides = {}) {
  const session = agent();
  const res = await session.post('/api/auth/register').send({ ...testUser, ...overrides });
  if (res.status !== 201) throw new Error(`register failed: ${JSON.stringify(res.body)}`);
  return { session, user: res.body.user };
}
