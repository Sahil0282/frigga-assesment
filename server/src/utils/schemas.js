import { z } from 'zod';

/** A MongoDB ObjectId: 24 hex characters. */
export const objectId = (message = 'Invalid id') => z.string().regex(/^[a-f\d]{24}$/i, message);

/** Route params for /:id endpoints. */
export const objectIdParams = z.object({ id: objectId() });
