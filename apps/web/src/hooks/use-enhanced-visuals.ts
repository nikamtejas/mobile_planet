'use client';

import { useEffect, useState } from 'react';

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
}
interface NavigatorWithHints extends Navigator {
  connection?: NetworkInformationLike;
  deviceMemory?: number;
}

/**
 * Returns true only when a non-blocking 3D enhancement is safe to mount:
 * not reduced-motion, not data-saver / 2G, enough memory, and WebGL available —
 * and only AFTER the user first interacts (scroll/pointer/touch/key), then at
 * browser idle. Loading three.js inside the initial-load window costs seconds
 * of main-thread time on mid-range phones (TBT/INP), so the static poster is
 * all anyone gets until they actually engage with the page.
 *
 * Implements design-system/MASTER.md §A3 (3D = progressive enhancement only).
 */
export function useEnhancedVisuals(): boolean {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const nav = navigator as NavigatorWithHints;
    if (nav.connection?.saveData) return;
    if (nav.connection?.effectiveType && /2g/.test(nav.connection.effectiveType)) return;
    if (typeof nav.deviceMemory === 'number' && nav.deviceMemory < 4) return;

    // WebGL capability probe — covers the vast majority of devices (WebGPU not required).
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') ?? probe.getContext('webgl');
    if (!gl) return;

    let idleId: number | undefined;
    let timeoutId: number | undefined;
    const events = ['pointerdown', 'pointermove', 'touchstart', 'scroll', 'keydown'] as const;

    const onFirstInteraction = () => {
      for (const e of events) window.removeEventListener(e, onFirstInteraction);
      // Then wait for idle so the 3D layer never competes with an in-flight task.
      if (typeof window.requestIdleCallback === 'function') {
        idleId = window.requestIdleCallback(() => setEnabled(true), { timeout: 2000 });
      } else {
        timeoutId = window.setTimeout(() => setEnabled(true), 500);
      }
    };

    for (const e of events) {
      window.addEventListener(e, onFirstInteraction, { passive: true, once: true });
    }

    return () => {
      for (const e of events) window.removeEventListener(e, onFirstInteraction);
      if (idleId !== undefined) window.cancelIdleCallback(idleId);
      if (timeoutId !== undefined) clearTimeout(timeoutId);
    };
  }, []);

  return enabled;
}
