import { isProduction } from '../../config/env.js';
import * as authService from './auth.service.js';

export const AUTH_COOKIE = 'pc_token';

const baseCookie = {
  httpOnly: true,
  sameSite: 'lax',
  secure: isProduction,
  path: '/',
};

function setAuthCookie(res, user) {
  const token = authService.signToken(user._id);
  res.cookie(AUTH_COOKIE, token, { ...baseCookie, expires: authService.getTokenExpiry(token) });
}

export async function register(req, res) {
  const user = await authService.register(req.valid.body);
  setAuthCookie(res, user);
  res.status(201).json({ user });
}

export async function login(req, res) {
  const user = await authService.login(req.valid.body);
  setAuthCookie(res, user);
  res.json({ user });
}

export function logout(_req, res) {
  res.clearCookie(AUTH_COOKIE, baseCookie);
  res.status(204).end();
}

export function me(req, res) {
  res.json({ user: req.user });
}
