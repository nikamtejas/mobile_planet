import type { ErrorRequestHandler, RequestHandler } from 'express';

/** 404 for unmatched routes. */
export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({
    error: { code: 'NOT_FOUND', message: 'Resource not found' },
  });
};

/** Centralised error handler — keeps a consistent ApiError shape. */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const message = err instanceof Error ? err.message : 'Internal server error';
  // Avoid leaking internals to clients; full error is logged by pino-http.
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: process.env.NODE_ENV === 'production' ? 'Internal server error' : message,
    },
  });
};
