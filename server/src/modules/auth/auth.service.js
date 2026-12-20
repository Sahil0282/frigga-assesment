import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { User } from '../users/user.model.js';

const BCRYPT_ROUNDS = 10;

export async function register({ name, email, password }) {
  const existing = await User.exists({ email });
  if (existing) throw AppError.conflict('An account with this email already exists', 'EMAIL_TAKEN');

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  try {
    return await User.create({ name, email, passwordHash });
  } catch (err) {
    // two simultaneous sign-ups with the same email: the unique index decides
    if (err?.code === 11000) {
      throw AppError.conflict('An account with this email already exists', 'EMAIL_TAKEN');
    }
    throw err;
  }
}

export async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  // same error for unknown email and wrong password so accounts can't be enumerated
  const valid = user && (await bcrypt.compare(password, user.passwordHash));
  if (!valid) throw AppError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  return user;
}

export function signToken(userId) {
  return jwt.sign({ sub: userId.toString() }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });
}

/** Returns the user id inside a valid token, or null for a missing/expired/tampered token. */
export function verifyToken(token) {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}

export function getTokenExpiry(token) {
  const { exp } = jwt.decode(token);
  return new Date(exp * 1000);
}
