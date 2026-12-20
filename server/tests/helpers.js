import request from 'supertest';
import { createApp } from '../src/app.js';

export const app = createApp();
export const api = () => request(app);

/** Returns a supertest agent that keeps cookies, i.e. a logged-in browser session. */
export function agent() {
  return request.agent(app);
}
