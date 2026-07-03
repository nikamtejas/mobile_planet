import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import jwt from 'jsonwebtoken';
import { ApiError } from '../utils/errors';
import { env } from '../config/env';
import { captureError } from '../services/sentry';

/** 404 for unmatched routes. */
export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Resource not found' } });
};

/** Centralised error handler — keeps a consistent ApiError shape. */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  // Validation errors thrown from services → 422 with zod messages.
  if (err instanceof ZodError) {
    res
      .status(422)
      .json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid input', details: err.flatten() } });
    return;
  }

  if (err instanceof ApiError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  // Bad/expired JWT (covers TokenExpiredError, which extends JsonWebTokenError).
  if (err instanceof jwt.JsonWebTokenError) {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' } });
    return;
  }

  // Unexpected 5xx → report to Sentry (no-op unless SENTRY_DSN is set).
  captureError(err);
  if (env.NODE_ENV !== 'test') {
    console.error(err);
  }
  const message =
    env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err instanceof Error
        ? err.message
        : 'Internal server error';
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message } });
};
