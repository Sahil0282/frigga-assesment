import { AppError } from '../utils/AppError.js';
import { formatZodIssues } from './errorHandler.js';

/**
 * validate({ body, params, query }) — parses each part with its zod schema.
 * Parsed (trimmed, coerced, defaulted) values are placed on req.valid.
 */
export function validate(schemas) {
  return (req, _res, next) => {
    const issues = [];
    req.valid = {};

    for (const part of ['params', 'query', 'body']) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part] ?? {});
      if (result.success) {
        req.valid[part] = result.data;
      } else {
        issues.push(...formatZodIssues(result.error));
      }
    }

    if (issues.length) {
      return next(AppError.badRequest('Invalid request', issues, 'VALIDATION_ERROR'));
    }
    next();
  };
}
