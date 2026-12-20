import { z } from 'zod';

export const listIncidentsQuery = z.object({
  status: z.enum(['open', 'resolved', 'all']).default('all'),
  monitor: z
    .string()
    .regex(/^[a-f\d]{24}$/i, 'Invalid monitor id')
    .optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
