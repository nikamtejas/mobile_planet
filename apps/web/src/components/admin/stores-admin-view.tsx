'use client';

import { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { storesAdminApi } from '@/lib/client-api';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { StoreInput, StoreLocationDto } from '@mobile-planet/types';

const inputCls =
  'h-9 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';

const EMPTY: StoreInput = { name: '', address: '', city: '', state: 'Maharashtra', pincode: '', lat: 0, lng: 0 };

function StoreForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: StoreInput;
  submitLabel: string;
  onSubmit: (v: StoreInput) => Promise<void>;
  onCancel?: () => void;
}) {
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof StoreInput, isNum = false) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: isNum ? Number(e.target.value) : e.target.value });

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      await onSubmit(f);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2 rounded-xl border border-border bg-card p-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <input className={inputCls} placeholder="Store name" value={f.name} onChange={set('name')} />
        <input className={inputCls} placeholder="Phone (optional)" value={f.phone ?? ''} onChange={(e) => setF({ ...f, phone: e.target.value })} />
      </div>
      <input className={cn(inputCls, 'w-full')} placeholder="Address" value={f.address} onChange={set('address')} />
      <div className="grid gap-2 sm:grid-cols-3">
        <input className={inputCls} placeholder="City" value={f.city} onChange={set('city')} />
        <input className={inputCls} placeholder="State" value={f.state} onChange={set('state')} />
        <input className={inputCls} placeholder="Pincode" value={f.pincode} onChange={set('pincode')} />
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <input className={inputCls} placeholder="Latitude" inputMode="decimal" value={String(f.lat)} onChange={set('lat', true)} />
        <input className={inputCls} placeholder="Longitude" inputMode="decimal" value={String(f.lng)} onChange={set('lng', true)} />
        <input className={inputCls} placeholder="Hours (optional)" value={f.hours ?? ''} onChange={(e) => setF({ ...f, hours: e.target.value })} />
      </div>
      <div className="flex gap-2">
        <Button type="button" size="sm" onClick={submit} disabled={busy}>{submitLabel}</Button>
        {onCancel && <Button type="button" size="sm" variant="outline" onClick={onCancel}>Cancel</Button>}
      </div>
      {err && <p className="text-xs text-destructive">{err}</p>}
    </div>
  );
}

function StoreRow({ s, onChanged }: { s: StoreLocationDto; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const remove = async () => { if (confirm(`Delete ${s.name}?`)) { await storesAdminApi.remove(s.id); onChanged(); } };

  if (editing) {
    return (
      <li>
        <StoreForm
          initial={{ name: s.name, address: s.address, city: s.city, state: s.state, pincode: s.pincode, lat: s.lat, lng: s.lng, ...(s.phone ? { phone: s.phone } : {}), ...(s.hours ? { hours: s.hours } : {}) }}
          submitLabel="Save"
          onSubmit={async (v) => { await storesAdminApi.update(s.id, v); setEditing(false); onChanged(); }}
          onCancel={() => setEditing(false)}
        />
      </li>
    );
  }

  return (
    <li className="flex items-start justify-between gap-3 rounded-lg border border-border bg-card p-3 text-sm">
      <div>
        <p className="font-semibold">{s.name}</p>
        <p className="text-muted-foreground">{s.address}, {s.city}, {s.state} {s.pincode}</p>
        <p className="text-xs text-muted-foreground">
          {s.lat.toFixed(4)}, {s.lng.toFixed(4)}{s.phone ? ` · ${s.phone}` : ''}{s.hours ? ` · ${s.hours}` : ''}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => setEditing(true)}>Edit</Button>
        <button type="button" onClick={remove} aria-label="Delete" className="text-muted-foreground hover:text-destructive">
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </li>
  );
}

export function StoresAdminView() {
  const [stores, setStores] = useState<StoreLocationDto[]>([]);
  const [adding, setAdding] = useState(false);
  const load = useCallback(() => storesAdminApi.list().then((r) => setStores(r.data)), []);
  useEffect(() => { void load(); }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">Store locations</h1>
        {!adding && <Button type="button" size="sm" onClick={() => setAdding(true)}>+ New store</Button>}
      </div>
      {adding && (
        <StoreForm
          initial={EMPTY}
          submitLabel="Create"
          onSubmit={async (v) => { await storesAdminApi.create(v); setAdding(false); load(); }}
          onCancel={() => setAdding(false)}
        />
      )}
      <ul className="space-y-2">
        {stores.map((s) => (
          <StoreRow key={s.id} s={s} onChanged={load} />
        ))}
      </ul>
    </div>
  );
}
