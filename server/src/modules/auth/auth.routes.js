import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { authLimiter } from '../../middleware/rateLimit.js';
import { loginSchema, registerSchema } from './auth.schemas.js';
import * as controller from './auth.controller.js';

export const authRoutes = Router();

authRoutes.post('/register', authLimiter, validate({ body: registerSchema }), controller.register);
authRoutes.post('/login', authLimiter, validate({ body: loginSchema }), controller.login);
authRoutes.post('/logout', controller.logout);
authRoutes.get('/me', requireAuth, controller.me);
