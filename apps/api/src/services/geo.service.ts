import type { StoreSearchOriginDto } from '@mobile-planet/types';
import { env } from '../config/env';
import { centroid } from '../utils/geo';
import { PincodeGeoModel } from '../models/pincode-geo.model';
import { StoreLocationModel } from '../models/store-location.model';

/**
 * Resolve where the customer is, so stores can be ranked by real distance.
 *
 * Priority:
 *  1. Browser geolocation (lat/lng passed straight through) — 'location'.
 *  2. Pincode, via the Mongo cache or a realtime external geocode — 'geocoded'.
 *  3. Pincode-prefix approximation: centroid of our own stores that share the
 *     pincode's 3- or 2-digit region prefix — 'approximate'.
 *
 * Returns null when nothing can be resolved; callers then skip distances and
 * fall back to alphabetical ordering.
 */
export async function resolveOrigin(input: {
  lat?: number;
  lng?: number;
  pincode?: string;
}): Promise<StoreSearchOriginDto | null> {
  if (typeof input.lat === 'number' && typeof input.lng === 'number') {
    return { lat: input.lat, lng: input.lng, source: 'location' };
  }
  if (!input.pincode || !/^\d{6}$/.test(input.pincode)) return null;

  const cached = await PincodeGeoModel.findOne({ pincode: input.pincode }).lean();
  if (cached) return { lat: cached.lat, lng: cached.lng, source: 'geocoded' };

  const geocoded = await geocodePincode(input.pincode);
  if (geocoded) {
    await PincodeGeoModel.findOneAndUpdate(
      { pincode: input.pincode },
      { $set: { ...geocoded, source: 'nominatim', resolvedAt: new Date() } },
      { upsert: true },
    );
    return { ...geocoded, source: 'geocoded' };
  }

  return approximateFromStores(input.pincode);
}

/** Realtime pincode → coordinates via the configured geocoder. Best-effort:
 *  any failure (offline, timeout, no match) returns null and the finder
 *  degrades gracefully. Skipped entirely in tests. */
async function geocodePincode(pincode: string): Promise<{ lat: number; lng: number } | null> {
  if (env.NODE_ENV === 'test' || !env.GEOCODER_URL) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), env.GEOCODER_TIMEOUT_MS);
  try {
    const url = `${env.GEOCODER_URL}?format=jsonv2&countrycodes=in&limit=1&postalcode=${pincode}`;
    const res = await fetch(url, {
      signal: ctrl.signal,
      // Nominatim's usage policy requires an identifying UA.
      headers: { 'User-Agent': 'mobile-planet-store-finder/1.0' },
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as { lat?: string; lon?: string }[];
    const hit = rows[0];
    if (!hit?.lat || !hit.lon) return null;
    const lat = Number(hit.lat);
    const lng = Number(hit.lon);
    return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** No geocode available → approximate the pincode by the centroid of our own
 *  stores in the same postal region (first 3 digits ≈ sorting district,
 *  first 2 ≈ postal circle). */
async function approximateFromStores(pincode: string): Promise<StoreSearchOriginDto | null> {
  const stores = await StoreLocationModel.find({}, { pincode: 1, lat: 1, lng: 1 }).lean();
  for (const prefixLen of [6, 3, 2]) {
    const prefix = pincode.slice(0, prefixLen);
    const near = stores.filter((s) => s.pincode.startsWith(prefix));
    const c = centroid(near);
    if (c) return { ...c, source: 'approximate' };
  }
  return null;
}
