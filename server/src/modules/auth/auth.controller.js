import * as authService from './auth.service.js';
import { clearAuthCookie, setAuthCookie } from './auth.cookie.js';

export async function register(req, res) {
  const user = await authService.register(req.valid.body);
  setAuthCookie(res, user._id);
  res.status(201).json({ user });
}

export async function login(req, res) {
  const user = await authService.login(req.valid.body);
  setAuthCookie(res, user._id);
  res.json({ user });
}

export function logout(_req, res) {
  clearAuthCookie(res);
  res.status(204).end();
}

export function me(req, res) {
  res.json({ user: req.user });
}
