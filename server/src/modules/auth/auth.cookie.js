import { cookieSecure } from '../../config/env.js';
import { getTokenExpiry, signToken } from './auth.service.js';

/** Name of the session cookie. It holds the signed JWT and is never readable by browser JavaScript. */
export const AUTH_COOKIE = 'pc_token';

const cookieOptions = {
  httpOnly: true, // not readable by JavaScript → safe from XSS token theft
  sameSite: 'lax', // not sent on cross-site POSTs → basic CSRF protection
  secure: cookieSecure, // HTTPS only in production
  path: '/',
};

export function setAuthCookie(res, userId) {
  const token = signToken(userId);
  res.cookie(AUTH_COOKIE, token, { ...cookieOptions, expires: getTokenExpiry(token) });
}

export function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE, cookieOptions);
}
