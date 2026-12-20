import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { AppError } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';
import { isProduction } from '../config/env.js';

export function formatZodIssues(error) {
  return error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));
}

/** Maps any thrown error to a consistent JSON shape. Must be registered last. */
export function errorHandler(err, req, res, _next) {
  let status = 500;
  let body = { code: 'INTERNAL_ERROR', message: 'Something went wrong' };

  if (err instanceof AppError) {
    status = err.status;
    body = { code: err.code, message: err.message, details: err.details };
  } else if (err instanceof ZodError) {
    status = 400;
    body = { code: 'VALIDATION_ERROR', message: 'Invalid request', details: formatZodIssues(err) };
  } else if (err?.type === 'entity.parse.failed') {
    status = 400;
    body = { code: 'INVALID_JSON', message: 'Request body is not valid JSON' };
  } else if (err?.type === 'entity.too.large') {
    status = 413;
    body = { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' };
  } else if (err instanceof mongoose.Error.CastError) {
    status = 400;
    body = { code: 'INVALID_ID', message: `Invalid value for ${err.path}` };
  } else if (err?.code === 11000) {
    status = 409;
    body = { code: 'CONFLICT', message: 'A record with these details already exists' };
  }

  if (status >= 500) {
    logger.error(`${req.method} ${req.originalUrl}`, err);
    if (!isProduction && err?.message) body.message = err.message;
  }

  if (body.details === undefined) delete body.details;
  res.status(status).json({ error: body });
}
