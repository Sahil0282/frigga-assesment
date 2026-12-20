import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { validate } from '../../middleware/validate.js';
import { listIncidentsQuery } from './incident.schemas.js';
import * as controller from './incident.controller.js';

export const incidentRoutes = Router();

incidentRoutes.get('/', requireAuth, validate({ query: listIncidentsQuery }), controller.list);
