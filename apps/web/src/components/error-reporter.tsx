'use client';

import { useEffect } from 'react';

/**
 * Initialises Sentry browser error tracking when NEXT_PUBLIC_SENTRY_DSN is set.
 * Lazily imported so the SDK never enters the bundle when unconfigured.
 */
export function ErrorReporter() {
  useEffect(() => {
    const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
    if (!dsn) return;
    void import('@sentry/browser').then((Sentry) => {
      Sentry.init({
        dsn,
        environment: process.env.NODE_ENV,
        // Errors only (no performance tracing) to keep quota + bundle small.
        tracesSampleRate: 0,
      });
    });
  }, []);
  return null;
}
