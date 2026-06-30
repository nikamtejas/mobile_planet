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
 * and only once the browser is idle, so it never competes with LCP or hydration.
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

    // Defer to idle so the 3D layer never competes with LCP/hydration.
    let idleId: number | undefined;
    let timeoutId: number | undefined;
    if (typeof window.requestIdleCallback === 'function') {
      idleId = window.requestIdleCallback(() => setEnabled(true), { timeout: 2500 });
    } else {
      timeoutId = window.setTimeout(() => setEnabled(true), 1500);
    }

    return () => {
      if (idleId !== undefined) window.cancelIdleCallback(idleId);
      if (timeoutId !== undefined) clearTimeout(timeoutId);
    };
  }, []);

  return enabled;
}
