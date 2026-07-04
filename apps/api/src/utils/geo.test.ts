import { describe, expect, it } from 'vitest';
import { centroid, haversineKm, roundKm } from './geo';

const PUNE_KP = { lat: 18.5362, lng: 73.8939 }; // Koregaon Park
const PUNE_FC = { lat: 18.5236, lng: 73.8478 }; // FC Road
const MUMBAI_BANDRA = { lat: 19.0607, lng: 72.8362 };
const BLR_INDIRANAGAR = { lat: 12.9719, lng: 77.6412 };

describe('haversineKm', () => {
  it('is zero for the same point', () => {
    expect(haversineKm(PUNE_KP, PUNE_KP)).toBe(0);
  });

  it('measures within-city distances (Pune KP → FC Road ≈ 5 km)', () => {
    const km = haversineKm(PUNE_KP, PUNE_FC);
    expect(km).toBeGreaterThan(3);
    expect(km).toBeLessThan(7);
  });

  it('measures intercity distances (Pune → Mumbai ≈ 125 km)', () => {
    const km = haversineKm(PUNE_KP, MUMBAI_BANDRA);
    expect(km).toBeGreaterThan(100);
    expect(km).toBeLessThan(150);
  });

  it('is symmetric', () => {
    expect(haversineKm(PUNE_KP, BLR_INDIRANAGAR)).toBeCloseTo(
      haversineKm(BLR_INDIRANAGAR, PUNE_KP),
      6,
    );
  });
});

describe('roundKm', () => {
  it('keeps one decimal under 10 km', () => {
    expect(roundKm(2.44)).toBe(2.4);
    expect(roundKm(9.96)).toBe(10);
  });

  it('rounds to whole km at 10 km and above', () => {
    expect(roundKm(123.6)).toBe(124);
  });
});

describe('centroid', () => {
  it('returns null for no points', () => {
    expect(centroid([])).toBeNull();
  });

  it('averages coordinates', () => {
    const c = centroid([
      { lat: 10, lng: 70 },
      { lat: 20, lng: 80 },
    ]);
    expect(c).toEqual({ lat: 15, lng: 75 });
  });
});
