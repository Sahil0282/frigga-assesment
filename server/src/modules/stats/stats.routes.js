import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { validate } from '../../middleware/validate.js';
import { objectIdParams } from '../monitors/monitor.schemas.js';
import { rangeQuery } from './stats.schemas.js';
import * as controller from './stats.controller.js';

// mounted at /api/monitors/:id
export const monitorStatsRoutes = Router({ mergeParams: true });
monitorStatsRoutes.get(
  '/stats',
  requireAuth,
  validate({ params: objectIdParams, query: rangeQuery }),
  controller.monitorStats,
);

// mounted at /api/dashboard
export const dashboardRoutes = Router();
dashboardRoutes.get('/summary', requireAuth, controller.dashboardSummary);
