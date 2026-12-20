import { z } from 'zod';
import { objectId } from '../../utils/schemas.js';

export const listIncidentsQuery = z.object({
  status: z.enum(['open', 'resolved', 'all']).default('all'),
  monitor: objectId('Invalid monitor id').optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
