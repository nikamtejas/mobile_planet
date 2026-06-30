'use client';

import dynamic from 'next/dynamic';
import { useEnhancedVisuals } from '@/hooks/use-enhanced-visuals';

// Code-split: `three` + R3F never enter the initial bundle. ssr:false keeps it out of SSR/LCP.
const HeroFuturistic = dynamic(() => import('@/components/ui/hero-futuristic'), { ssr: false });

/**
 * Mounts the 3D hero only when it's safe (capable device + textures configured),
 * layered behind the static hero content. Otherwise renders nothing and the
 * static backdrop in <Hero/> is what users (and crawlers) see.
 */
export function Hero3DLayer({
  textureUrl,
  depthUrl,
}: {
  textureUrl?: string | undefined;
  depthUrl?: string | undefined;
}) {
  const enabled = useEnhancedVisuals();
  if (!enabled || !textureUrl || !depthUrl) return null;

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-0">
      <HeroFuturistic textureUrl={textureUrl} depthUrl={depthUrl} />
    </div>
  );
}
