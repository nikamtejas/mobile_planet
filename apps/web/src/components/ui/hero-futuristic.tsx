'use client';

/**
 * Futuristic hero — WebGL depth-parallax of a product image.
 *
 * Adapted from the 21st.dev `hero-futuristic` (originally WebGPU + TSL + bloom) to comply with
 * design-system/MASTER.md:
 *  - WebGL (broad device support) instead of WebGPU (desktop-Chrome-only).
 *  - No post-processing/bloom (keeps it cheap; honors the perf budget).
 *  - Textures come from props (our CDN), never hotlinked third-party hosts.
 *  - This file is code-split and mounted via next/dynamic({ ssr:false }) only on capable
 *    devices (see use-enhanced-visuals.ts) — it never participates in SSR/LCP.
 */
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D uTexture;
  uniform sampler2D uDepth;
  uniform vec2 uPointer;
  uniform float uStrength;
  uniform vec2 uPlaneSize;
  uniform vec2 uImageSize;
  varying vec2 vUv;

  // Map UVs so the image "covers" the plane regardless of aspect ratio.
  vec2 coverUv(vec2 uv) {
    float planeAspect = uPlaneSize.x / uPlaneSize.y;
    float imageAspect = uImageSize.x / uImageSize.y;
    vec2 scale = planeAspect > imageAspect
      ? vec2(1.0, imageAspect / planeAspect)
      : vec2(planeAspect / imageAspect, 1.0);
    return (uv - 0.5) * scale + 0.5;
  }

  void main() {
    vec2 cuv = coverUv(vUv);
    float depth = texture2D(uDepth, cuv).r;
    vec2 offset = uPointer * depth * uStrength;
    vec3 color = texture2D(uTexture, cuv + offset).rgb;
    gl_FragColor = vec4(color, 1.0);
  }
`;

function ParallaxPlane({ textureUrl, depthUrl }: { textureUrl: string; depthUrl: string }) {
  // useTexture suspends until both are loaded, so they are always defined here.
  const [colorMap, depthMap] = useTexture([textureUrl, depthUrl]) as [THREE.Texture, THREE.Texture];
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const target = useRef(new THREE.Vector2(0, 0));
  const { viewport } = useThree();

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      target.current.set(
        (e.clientX / window.innerWidth) * 2 - 1,
        -((e.clientY / window.innerHeight) * 2 - 1),
      );
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  const uniforms = useMemo(() => {
    const img = colorMap.image as { width?: number; height?: number } | undefined;
    return {
      uTexture: { value: colorMap },
      uDepth: { value: depthMap },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uStrength: { value: 0.05 },
      uPlaneSize: { value: new THREE.Vector2(1, 1) },
      uImageSize: { value: new THREE.Vector2(img?.width ?? 1, img?.height ?? 1) },
    };
  }, [colorMap, depthMap]);

  useFrame(() => {
    const mat = materialRef.current;
    if (!mat) return;
    const pointerU = mat.uniforms.uPointer;
    const planeU = mat.uniforms.uPlaneSize;
    if (!pointerU || !planeU) return;
    (pointerU.value as THREE.Vector2).lerp(target.current, 0.08);
    (planeU.value as THREE.Vector2).set(viewport.width, viewport.height);
  });

  return (
    <mesh scale={[viewport.width, viewport.height, 1]}>
      <planeGeometry args={[1, 1]} />
      <shaderMaterial
        ref={materialRef}
        uniforms={uniforms}
        vertexShader={VERTEX}
        fragmentShader={FRAGMENT}
      />
    </mesh>
  );
}

export default function HeroFuturistic({
  textureUrl,
  depthUrl,
}: {
  textureUrl: string;
  depthUrl: string;
}) {
  return (
    <Canvas flat dpr={[1, 1.5]} gl={{ antialias: true, powerPreference: 'low-power' }}>
      <Suspense fallback={null}>
        <ParallaxPlane textureUrl={textureUrl} depthUrl={depthUrl} />
      </Suspense>
    </Canvas>
  );
}
