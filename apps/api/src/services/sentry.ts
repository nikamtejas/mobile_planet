import * as Sentry from '@sentry/node';
import { env } from '../config/env';

let enabled = false;

/** Initialise Sentry error tracking when SENTRY_DSN is set. Call once at boot. */
export function initSentry(): void {
  if (!env.SENTRY_DSN) return;
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.NODE_ENV,
    tracesSampleRate: 0, // errors only; enable tracing later if needed
  });
  enabled = true;
  console.log('🛰  Sentry error tracking enabled');
}

/** Report an unexpected (5xx) error. No-op when Sentry is not configured. */
export function captureError(err: unknown): void {
  if (enabled) Sentry.captureException(err);
}
