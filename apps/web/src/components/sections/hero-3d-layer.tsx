'use client';

import dynamic from 'next/dynamic';
import { useEnhancedVisuals } from '@/hooks/use-enhanced-visuals';

// Code-split: three + R3F never enter the initial bundle. ssr:false keeps it out of SSR/LCP.
const HeroPhone3D = dynamic(() => import('@/components/ui/hero-phone-3d'), { ssr: false });

/**
 * Mounts the 3D phone only when it's safe (capable device, not reduced-motion,
 * good network), layered over the static poster in <Hero/>. Otherwise renders
 * nothing and the static poster (LCP-safe, indexable) is what everyone sees.
 */
export function Hero3DLayer() {
  const enabled = useEnhancedVisuals();
  if (!enabled) return null;
  return (
    <div aria-hidden className="absolute inset-0 z-10">
      <HeroPhone3D />
    </div>
  );
}
