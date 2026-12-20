import { z } from 'zod';
import { RANGES } from './stats.logic.js';

export const rangeQuery = z.object({
  range: z.enum(Object.keys(RANGES)).default('24h'),
});
