import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { validate } from '../../middleware/validate.js';
import { objectIdParams } from '../monitors/monitor.schemas.js';
import { listChecksQuery } from './check.schemas.js';
import * as controller from './check.controller.js';

// mounted at /api/monitors/:id
export const checkRoutes = Router({ mergeParams: true });

checkRoutes.use(requireAuth);
checkRoutes.get(
  '/checks',
  validate({ params: objectIdParams, query: listChecksQuery }),
  controller.list,
);
checkRoutes.post('/check', validate({ params: objectIdParams }), controller.runNow);
