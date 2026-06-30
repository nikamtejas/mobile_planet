import type { RequestHandler } from 'express';
import type { ZodTypeAny } from 'zod';

/**
 * Validate `req.query` against a zod schema. On success the parsed (and coerced)
 * value is stored on `res.locals.validatedQuery` for the handler to consume.
 */
export const validateQuery =
  (schema: ZodTypeAny): RequestHandler =>
  (req, res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid query parameters',
          details: result.error.flatten(),
        },
      });
      return;
    }
    res.locals.validatedQuery = result.data;
    next();
  };

/** Validate `req.body` against a zod schema; parsed value -> res.locals.validatedBody. */
export const validateBody =
  (schema: ZodTypeAny): RequestHandler =>
  (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid request body',
          details: result.error.flatten(),
        },
      });
      return;
    }
    res.locals.validatedBody = result.data;
    next();
  };
