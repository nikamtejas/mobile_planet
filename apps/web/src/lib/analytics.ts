/**
 * Lightweight conversion analytics. Works with Plausible (NEXT_PUBLIC_PLAUSIBLE_DOMAIN)
 * and/or GA4 (NEXT_PUBLIC_GA_ID) — the scripts are injected by <AnalyticsScripts/>
 * in the root layout. No-ops silently when neither is configured.
 */

export type AnalyticsEvent = 'add_to_cart' | 'begin_checkout' | 'purchase' | 'buyback_quote';

declare global {
  interface Window {
    plausible?: (event: string, opts?: { props?: Record<string, string | number> }) => void;
    gtag?: (...args: unknown[]) => void;
  }
}

export function track(event: AnalyticsEvent, props: Record<string, string | number> = {}): void {
  try {
    window.plausible?.(event, { props });
    window.gtag?.('event', event, props);
  } catch {
    /* analytics must never break the app */
  }
}

/** Fire an event at most once per key per session (e.g. purchase per order id). */
export function trackOnce(key: string, event: AnalyticsEvent, props: Record<string, string | number> = {}): void {
  try {
    const k = `mp_evt_${key}`;
    if (sessionStorage.getItem(k)) return;
    sessionStorage.setItem(k, '1');
  } catch {
    /* storage unavailable → still fire */
  }
  track(event, props);
}
