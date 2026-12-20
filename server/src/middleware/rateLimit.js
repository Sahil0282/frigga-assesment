import { rateLimit } from 'express-rate-limit';
import { isTest } from '../config/env.js';

/** Slows down password guessing on login/register: 20 attempts per 15 minutes per IP. */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => isTest,
  handler: (_req, res) => {
    res.status(429).json({
      error: { code: 'RATE_LIMITED', message: 'Too many attempts, please try again later' },
    });
  },
});
