'use client';

import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import type { Group } from 'three';

/**
 * Lightweight, self-contained 3D phone (no external textures/models) so it works
 * offline and stays tiny. Loaded via next/dynamic({ssr:false}) only on capable
 * devices — see <Hero3DLayer/> and design-system/MASTER.md §A3.
 */
function Phone() {
  const ref = useRef<Group>(null);
  useFrame((_state, delta) => {
    if (ref.current) ref.current.rotation.y += delta * 0.5;
  });
  return (
    <group ref={ref} rotation={[0.25, 0.5, 0]}>
      <RoundedBox args={[1.6, 3.2, 0.2]} radius={0.16} smoothness={4}>
        <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.35} />
      </RoundedBox>
      <RoundedBox args={[1.44, 3.0, 0.22]} radius={0.12} smoothness={4} position={[0, 0, 0.02]}>
        <meshStandardMaterial color="#15803d" emissive="#15803d" emissiveIntensity={0.25} roughness={0.2} />
      </RoundedBox>
      <mesh position={[-0.45, 1.05, 0.15]}>
        <boxGeometry args={[0.5, 0.5, 0.08]} />
        <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.3} />
      </mesh>
    </group>
  );
}

export default function HeroPhone3D() {
  return (
    <Canvas
      camera={{ position: [0, 0, 6], fov: 40 }}
      dpr={[1, 1.5]}
      gl={{ antialias: true, powerPreference: 'low-power' }}
    >
      <ambientLight intensity={0.6} />
      <directionalLight position={[3, 4, 5]} intensity={1.2} />
      <directionalLight position={[-4, -2, -3]} intensity={0.4} color="#38bdf8" />
      <Phone />
    </Canvas>
  );
}
