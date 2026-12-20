import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { validate } from '../../middleware/validate.js';
import { objectIdParams } from '../../utils/schemas.js';
import { createMonitorSchema, updateMonitorSchema } from './monitor.schemas.js';
import * as controller from './monitor.controller.js';

export const monitorRoutes = Router();
const withId = validate({ params: objectIdParams });

monitorRoutes.use(requireAuth);

monitorRoutes.get('/', controller.list);
monitorRoutes.post('/', validate({ body: createMonitorSchema }), controller.create);
monitorRoutes.get('/:id', withId, controller.getOne);
monitorRoutes.patch(
  '/:id',
  validate({ params: objectIdParams, body: updateMonitorSchema }),
  controller.update,
);
monitorRoutes.delete('/:id', withId, controller.remove);
monitorRoutes.post('/:id/pause', withId, controller.pause);
monitorRoutes.post('/:id/resume', withId, controller.resume);
