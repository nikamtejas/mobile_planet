import type { RequestHandler } from 'express';
import type { ZodTypeAny } from 'zod';

// Invalid input → 422 with the zod field errors (per spec acceptance).
function fail(message: string, details: unknown) {
  return { error: { code: 'VALIDATION_ERROR', message, details } };
}

/** Validate `req.body`; parsed value → res.locals.validatedBody. */
export const validateBody =
  (schema: ZodTypeAny): RequestHandler =>
  (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(422).json(fail('Invalid request body', result.error.flatten()));
      return;
    }
    res.locals.validatedBody = result.data;
    next();
  };

/** Validate `req.query`; parsed value → res.locals.validatedQuery. */
export const validateQuery =
  (schema: ZodTypeAny): RequestHandler =>
  (req, res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      res.status(422).json(fail('Invalid query parameters', result.error.flatten()));
      return;
    }
    res.locals.validatedQuery = result.data;
    next();
  };

/** Validate `req.params`; parsed value → res.locals.validatedParams. */
export const validateParams =
  (schema: ZodTypeAny): RequestHandler =>
  (req, res, next) => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      res.status(422).json(fail('Invalid path parameters', result.error.flatten()));
      return;
    }
    res.locals.validatedParams = result.data;
    next();
  };
