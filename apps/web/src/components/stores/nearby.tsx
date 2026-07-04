import type { NearbyStoreInfoDto } from '@mobile-planet/types';
import { cn } from '@/lib/utils';

/** Browser geolocation as a promise; rejects when denied/unavailable. */
export function locate(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Location is not available in this browser'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => reject(new Error('Could not get your location — enter your pincode instead')),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300_000 },
    );
  });
}

/** "2.4 km away · Open now · closes 9:00 PM" line under a store name. */
export function StoreMeta({ info }: { info: NearbyStoreInfoDto }) {
  if (info.distanceKm === undefined && !info.openLabel) return null;
  return (
    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
      {info.distanceKm !== undefined && (
        <span className="font-medium text-foreground">{info.distanceKm} km away</span>
      )}
      {info.openLabel && (
        <span className={cn('font-medium', info.openNow ? 'text-primary' : 'text-muted-foreground')}>
          {info.openLabel}
        </span>
      )}
    </span>
  );
}
