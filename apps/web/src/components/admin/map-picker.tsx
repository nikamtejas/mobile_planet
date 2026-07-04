'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const inputCls =
  'h-9 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';

// Centre of India — the view before any location is chosen.
const INDIA: L.LatLngTuple = [21.0, 78.5];

/** Image-free map pin (Leaflet's default icon assets don't survive bundling). */
const pin = L.divIcon({
  className: '',
  html: '<div style="width:22px;height:22px;border-radius:50% 50% 50% 0;background:hsl(160 84% 30%);transform:rotate(-45deg);border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45)"></div>',
  iconSize: [22, 22],
  iconAnchor: [11, 22],
});

/**
 * Pick a store location on an OpenStreetMap map instead of typing lat/lng:
 * search a place, click the map, or drag the pin — every change reports the
 * coordinates via `onPick`. Typing in the lat/lng fields still moves the pin.
 */
export function MapPicker({
  lat,
  lng,
  onPick,
}: {
  lat: number;
  lng: number;
  onPick: (lat: number, lng: number) => void;
}) {
  const divRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const hasFix = Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);

  useEffect(() => {
    if (!divRef.current || mapRef.current) return;
    const start: L.LatLngTuple = hasFix ? [lat, lng] : INDIA;
    const map = L.map(divRef.current, { scrollWheelZoom: true }).setView(start, hasFix ? 15 : 4);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker(start, { draggable: true, icon: pin }).addTo(map);
    marker.on('dragend', () => {
      const p = marker.getLatLng();
      onPickRef.current(round6(p.lat), round6(p.lng));
    });
    map.on('click', (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      onPickRef.current(round6(e.latlng.lat), round6(e.latlng.lng));
    });

    mapRef.current = map;
    markerRef.current = marker;
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Mount-only: live lat/lng updates are handled by the sync effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the pin in sync when lat/lng are edited in the form fields.
  useEffect(() => {
    if (hasFix && markerRef.current) markerRef.current.setLatLng([lat, lng]);
  }, [lat, lng, hasFix]);

  const search = async (e: FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setErr(null);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=in&limit=1&q=${encodeURIComponent(query)}`,
        { headers: { accept: 'application/json' } },
      );
      const rows = (await res.json()) as { lat?: string; lon?: string }[];
      const hit = rows[0];
      if (!hit?.lat || !hit.lon) {
        setErr('No match — try adding the city or pincode');
        return;
      }
      const la = round6(Number(hit.lat));
      const lo = round6(Number(hit.lon));
      mapRef.current?.setView([la, lo], 15);
      markerRef.current?.setLatLng([la, lo]);
      onPickRef.current(la, lo);
    } catch {
      setErr('Search failed — check your connection');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-2">
      <form onSubmit={search} className="flex gap-2">
        <input
          className={cn(inputCls, 'flex-1')}
          placeholder="Search a place, area or pincode…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search location"
        />
        <Button type="submit" size="sm" variant="outline" disabled={searching || !query.trim()}>
          {searching ? 'Searching…' : 'Search'}
        </Button>
      </form>
      <div ref={divRef} className="h-64 w-full rounded-lg border border-border" aria-label="Map" />
      <p className="text-xs text-muted-foreground">
        Click the map (or drag the pin) to set the store’s exact location — the latitude and
        longitude fill in automatically.
      </p>
      {err && <p className="text-xs text-destructive">{err}</p>}
    </div>
  );
}

const round6 = (n: number): number => Math.round(n * 1e6) / 1e6;
