import { AppError } from '../utils/AppError.js';
import { verifyToken } from '../modules/auth/auth.service.js';
import { AUTH_COOKIE } from '../modules/auth/auth.controller.js';
import { User } from '../modules/users/user.model.js';

/** Requires a valid session cookie and loads the user onto req.user. */
export async function requireAuth(req, _res, next) {
  const userId = verifyToken(req.cookies?.[AUTH_COOKIE]);
  if (!userId) return next(AppError.unauthorized());

  const user = await User.findById(userId);
  if (!user) return next(AppError.unauthorized());

  req.user = user.toJSON();
  next();
}
