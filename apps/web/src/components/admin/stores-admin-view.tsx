'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import dynamic from 'next/dynamic';
import { PackageSearch, Trash2, X } from 'lucide-react';
import { catalogAdminApi, storesAdminApi } from '@/lib/client-api';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type {
  ProductCardDto,
  StoreInput,
  StoreLocationDto,
  StoreStockDto,
  VariantDto,
} from '@mobile-planet/types';

// Leaflet touches `window` at import time — load the map only in the browser.
const MapPicker = dynamic(() => import('./map-picker').then((m) => m.MapPicker), {
  ssr: false,
  loading: () => <div className="h-64 w-full animate-pulse rounded-lg border border-border bg-muted/40" />,
});

const inputCls =
  'h-9 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';

const EMPTY: StoreInput = { name: '', address: '', city: '', state: 'Maharashtra', pincode: '', lat: 0, lng: 0 };

function StoreForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
  copyStores,
}: {
  initial: StoreInput;
  submitLabel: string;
  onSubmit: (v: StoreInput, copyFromId?: string) => Promise<void>;
  onCancel?: () => void;
  /** When set (create flow), offer to copy all pickup stock from one of these stores. */
  copyStores?: StoreLocationDto[];
}) {
  const [f, setF] = useState(initial);
  const [copyFrom, setCopyFrom] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof StoreInput, isNum = false) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: isNum ? Number(e.target.value) : e.target.value });

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      await onSubmit(f, copyFrom || undefined);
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
      <MapPicker lat={f.lat} lng={f.lng} onPick={(lat, lng) => setF((prev) => ({ ...prev, lat, lng }))} />
      <div className="grid gap-2 sm:grid-cols-3">
        <input className={inputCls} placeholder="Latitude" inputMode="decimal" value={String(f.lat)} onChange={set('lat', true)} />
        <input className={inputCls} placeholder="Longitude" inputMode="decimal" value={String(f.lng)} onChange={set('lng', true)} />
        <input className={inputCls} placeholder='Hours, e.g. "10am–9pm · Mon closed"' value={f.hours ?? ''} onChange={(e) => setF({ ...f, hours: e.target.value })} />
      </div>
      {copyStores && copyStores.length > 0 && (
        <div>
          <select
            className={cn(inputCls, 'w-full cursor-pointer')}
            value={copyFrom}
            onChange={(e) => setCopyFrom(e.target.value)}
            aria-label="Copy pickup stock from"
          >
            <option value="">Don’t copy stock — start empty</option>
            {copyStores.map((s) => (
              <option key={s.id} value={s.id}>
                Copy all pickup stock from {s.name} ({s.city})
              </option>
            ))}
          </select>
          {copyFrom && (
            <p className="mt-1 text-xs text-muted-foreground">
              The new store starts with the same shelf stock as the selected store.
            </p>
          )}
        </div>
      )}
      <div className="flex gap-2">
        <Button type="button" size="sm" onClick={submit} disabled={busy}>{submitLabel}</Button>
        {onCancel && <Button type="button" size="sm" variant="outline" onClick={onCancel}>Cancel</Button>}
      </div>
      {err && <p className="text-xs text-destructive">{err}</p>}
    </div>
  );
}

/** Find a phone by name and pick the exact variant — the SKU is filled in
 *  behind the scenes, so no one has to know or type SKUs. */
function SkuPicker({ value, onPick }: { value: string; onPick: (sku: string) => void }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<ProductCardDto[]>([]);
  const [variants, setVariants] = useState<VariantDto[] | null>(null);
  const [productTitle, setProductTitle] = useState('');

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setResults([]);
      return undefined;
    }
    const t = setTimeout(() => {
      void catalogAdminApi
        .listProducts(`q=${encodeURIComponent(term)}&limit=5`)
        .then((r) => setResults(r.data))
        .catch(() => setResults([]));
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const pickProduct = async (p: ProductCardDto) => {
    setResults([]);
    setQ('');
    setProductTitle(p.title);
    setVariants(null);
    try {
      const r = await catalogAdminApi.getProduct(p.slug);
      setVariants(r.data.variants);
    } catch {
      setVariants([]);
    }
  };

  if (value) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md bg-primary/10 px-2 py-1.5 text-xs font-medium text-primary">
        {productTitle ? `${productTitle} · ` : ''}
        <span className="font-mono">{value}</span>
        <button
          type="button"
          aria-label="Clear selected phone"
          onClick={() => {
            onPick('');
            setProductTitle('');
            setVariants(null);
          }}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </span>
    );
  }

  return (
    <div className="relative min-w-64 flex-1">
      <input
        className={cn(inputCls, 'w-full')}
        placeholder="Search a phone to add…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Search a phone"
      />
      {results.length > 0 && (
        <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-md border border-border bg-card shadow-ds-md">
          {results.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-sm hover:bg-muted"
                onClick={() => void pickProduct(p)}
              >
                {p.title}
              </button>
            </li>
          ))}
        </ul>
      )}
      {variants !== null && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {variants.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {productTitle}: no variants found — add variants in Catalog first.
            </p>
          ) : (
            variants.map((v) => (
              <button
                key={v.sku}
                type="button"
                onClick={() => onPick(v.sku)}
                className="rounded-md border border-border px-2 py-1 text-xs hover:border-primary hover:bg-primary/5"
              >
                {v.color} · {v.ramGb}/{v.storageGb} GB
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

/** Per-store pickup inventory editor: set stock by SKU, copy a whole shelf
 *  from another store, and delete single rows or everything. */
function StockPanel({ storeId, otherStores }: { storeId: string; otherStores: StoreLocationDto[] }) {
  const [rows, setRows] = useState<StoreStockDto[] | null>(null);
  const [sku, setSku] = useState('');
  const [qty, setQty] = useState('');
  const [copyFrom, setCopyFrom] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(
    () => storesAdminApi.listStock(storeId).then((r) => setRows(r.data)),
    [storeId],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const run = async (op: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    setNote(null);
    try {
      await op();
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  const set = (skuValue: string, stockValue: number) =>
    run(async () => {
      await storesAdminApi.setStock(storeId, skuValue, stockValue);
    });

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!sku.trim() || qty === '') return;
    void set(sku.trim().toUpperCase(), Number(qty)).then(() => {
      setSku('');
      setQty('');
    });
  };

  const copy = () =>
    run(async () => {
      const r = await storesAdminApi.cloneStock(storeId, copyFrom);
      setNote(`Copied ${r.data.copied} SKUs (${r.data.inStock} in stock).`);
      setCopyFrom('');
    });

  const removeRow = (skuValue: string) =>
    run(async () => {
      await storesAdminApi.deleteStock(storeId, skuValue);
    });

  const clearAll = () => {
    if (!rows || rows.length === 0) return;
    if (!confirm(`Delete all ${rows.length} stock rows for this store?`)) return;
    void run(async () => {
      const r = await storesAdminApi.clearStock(storeId);
      setNote(`Deleted ${r.data.deleted} stock rows.`);
    });
  };

  return (
    <div className="mt-3 space-y-2 border-t border-border pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Pickup stock (by SKU)
        </p>
        {rows !== null && rows.length > 0 && (
          <button
            type="button"
            onClick={clearAll}
            disabled={busy}
            className="text-xs font-medium text-muted-foreground hover:text-destructive"
          >
            Delete all stock
          </button>
        )}
      </div>
      <form onSubmit={add} className="flex flex-wrap items-start gap-2">
        <SkuPicker value={sku} onPick={setSku} />
        <input className={cn(inputCls, 'w-20')} inputMode="numeric" placeholder="Qty" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} />
        <Button type="submit" size="sm" variant="outline" disabled={busy || !sku.trim() || qty === ''}>
          Add stock
        </Button>
      </form>
      {otherStores.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <select
            className={cn(inputCls, 'min-w-56 cursor-pointer')}
            value={copyFrom}
            onChange={(e) => setCopyFrom(e.target.value)}
            aria-label="Copy stock from store"
          >
            <option value="">Copy all stock from…</option>
            {otherStores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.city})
              </option>
            ))}
          </select>
          <Button type="button" size="sm" variant="outline" disabled={busy || !copyFrom} onClick={() => void copy()}>
            Copy stock
          </Button>
        </div>
      )}
      {rows === null ? (
        <p className="text-xs text-muted-foreground">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">No pickup stock configured yet.</p>
      ) : (
        <ul className="grid gap-1 sm:grid-cols-2">
          {rows.map((r) => (
            <li key={r.sku} className="flex items-center justify-between gap-2 rounded border border-border px-2 py-1 text-xs">
              <span className="truncate font-mono">{r.sku}</span>
              <span className="flex items-center gap-1">
                <input
                  className="h-6 w-14 rounded border border-input bg-background px-1 text-right text-xs"
                  inputMode="numeric"
                  defaultValue={String(r.stock)}
                  onBlur={(e) => {
                    const v = Number(e.target.value.replace(/\D/g, '') || '0');
                    if (v !== r.stock) void set(r.sku, v);
                  }}
                  aria-label={`Stock for ${r.sku}`}
                />
                units
                <button
                  type="button"
                  onClick={() => void removeRow(r.sku)}
                  disabled={busy}
                  aria-label={`Delete stock row ${r.sku}`}
                  className="ml-1 text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {note && <p className="text-xs text-primary">{note}</p>}
      {err && <p className="text-xs text-destructive">{err}</p>}
    </div>
  );
}

function StoreRow({
  s,
  allStores,
  onChanged,
}: {
  s: StoreLocationDto;
  allStores: StoreLocationDto[];
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [showStock, setShowStock] = useState(false);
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
    <li className="rounded-lg border border-border bg-card p-3 text-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{s.name}</p>
          <p className="text-muted-foreground">{s.address}, {s.city}, {s.state} {s.pincode}</p>
          <p className="text-xs text-muted-foreground">
            {s.lat.toFixed(4)}, {s.lng.toFixed(4)}{s.phone ? ` · ${s.phone}` : ''}{s.hours ? ` · ${s.hours}` : ''}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => setShowStock((v) => !v)}>
            <PackageSearch className="h-4 w-4" /> {showStock ? 'Hide stock' : 'Stock'}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setEditing(true)}>Edit</Button>
          <button type="button" onClick={remove} aria-label="Delete" className="text-muted-foreground hover:text-destructive">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
      {showStock && (
        <StockPanel storeId={s.id} otherStores={allStores.filter((x) => x.id !== s.id)} />
      )}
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
          copyStores={stores}
          onSubmit={async (v, copyFromId) => {
            const r = await storesAdminApi.create(v);
            if (copyFromId) await storesAdminApi.cloneStock(r.data.id, copyFromId);
            setAdding(false);
            load();
          }}
          onCancel={() => setAdding(false)}
        />
      )}
      <ul className="space-y-2">
        {stores.map((s) => (
          <StoreRow key={s.id} s={s} allStores={stores} onChanged={load} />
        ))}
      </ul>
    </div>
  );
}
