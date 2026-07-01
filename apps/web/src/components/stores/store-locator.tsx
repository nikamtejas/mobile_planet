'use client';

import { useEffect, useState } from 'react';
import { Clock, MapPin, Phone } from 'lucide-react';
import { storeApi } from '@/lib/client-api';
import { cn } from '@/lib/utils';
import type { StoreLocationDto } from '@mobile-planet/types';

function embedUrl(s: StoreLocationDto): string {
  const d = 0.01;
  const bbox = `${s.lng - d}%2C${s.lat - d}%2C${s.lng + d}%2C${s.lat + d}`;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${s.lat}%2C${s.lng}`;
}

export function StoreLocator({ initial }: { initial: StoreLocationDto[] }) {
  const [q, setQ] = useState('');
  const [stores, setStores] = useState<StoreLocationDto[]>(initial);
  const [selected, setSelected] = useState<StoreLocationDto | undefined>(initial[0]);

  useEffect(() => {
    const t = setTimeout(() => {
      void storeApi(q || undefined).then((r) => {
        setStores(r.data);
        setSelected(r.data[0]);
      });
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <div>
        <input
          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          placeholder="Search by city, pincode or store"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search stores"
        />
        <ul className="mt-4 space-y-2">
          {stores.length === 0 && <li className="text-sm text-muted-foreground">No stores found.</li>}
          {stores.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => setSelected(s)}
                className={cn(
                  'w-full cursor-pointer rounded-lg border p-3 text-left transition-colors',
                  selected?.id === s.id ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted',
                )}
              >
                <p className="font-semibold">{s.name}</p>
                <p className="mt-0.5 flex items-start gap-1 text-sm text-muted-foreground">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                  {s.address}, {s.city}, {s.state} - {s.pincode}
                </p>
                <p className="mt-1 flex flex-wrap gap-3 text-xs text-muted-foreground">
                  {s.phone && (
                    <span className="flex items-center gap-1">
                      <Phone className="h-3 w-3" aria-hidden />
                      {s.phone}
                    </span>
                  )}
                  {s.hours && (
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3" aria-hidden />
                      {s.hours}
                    </span>
                  )}
                </p>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="min-h-80 overflow-hidden rounded-xl border border-border">
        {selected ? (
          <iframe
            title={`Map of ${selected.name}`}
            src={embedUrl(selected)}
            className="h-full min-h-80 w-full"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full min-h-80 items-center justify-center text-muted-foreground">
            Select a store to view the map
          </div>
        )}
      </div>
    </div>
  );
}
