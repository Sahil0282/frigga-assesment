import { http } from './http.js';

export const authApi = {
  me: () => http.get('/auth/me').then((r) => r.user),
  login: (credentials) => http.post('/auth/login', credentials).then((r) => r.user),
  register: (details) => http.post('/auth/register', details).then((r) => r.user),
  logout: () => http.post('/auth/logout'),
};

export const monitorApi = {
  list: () => http.get('/monitors').then((r) => r.monitors),
  get: (id) => http.get(`/monitors/${id}`).then((r) => r.monitor),
  create: (data) => http.post('/monitors', data).then((r) => r.monitor),
  update: (id, data) => http.patch(`/monitors/${id}`, data).then((r) => r.monitor),
  remove: (id) => http.delete(`/monitors/${id}`),
  pause: (id) => http.post(`/monitors/${id}/pause`).then((r) => r.monitor),
  resume: (id) => http.post(`/monitors/${id}/resume`).then((r) => r.monitor),
  checkNow: (id) => http.post(`/monitors/${id}/check`),
  checks: (id, query) => http.get(`/monitors/${id}/checks`, query),
  stats: (id, range) => http.get(`/monitors/${id}/stats`, { range }),
};

export const incidentApi = {
  list: (query) => http.get('/incidents', query).then((r) => r.incidents),
};

export const dashboardApi = {
  summary: () => http.get('/dashboard/summary'),
};
