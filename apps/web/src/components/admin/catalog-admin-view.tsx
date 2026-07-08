'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Plus,
  Store,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { catalogAdminApi, storesAdminApi } from '@/lib/client-api';
import { ProductImagesField } from './image-upload';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatInr } from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
  BrandDto,
  ImportReport,
  ProductCardDto,
  ProductImage,
  ProductSpecs,
  SkuStoreStockDto,
  StoreLocationDto,
  VariantDto,
} from '@mobile-planet/types';

const inputCls =
  'h-9 w-full rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';
const rupees = (paise: number) => Math.round(paise / 100);

const slugify = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** Labelled form field — visible label + optional helper, never placeholder-only. */
function Field({
  label,
  required,
  hint,
  className,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={cn('block min-w-0', className)}>
      <span className="mb-1 block text-xs font-medium text-muted-foreground">
        {label}
        {required && <span className="text-destructive"> *</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted-foreground">{hint}</span>}
    </label>
  );
}

/* --------------------------- Specifications editor --------------------------- */

/** The real-world spec fields shoppers compare — mirrors productSpecsSchema. */
const SPEC_FIELDS: { key: keyof ProductSpecs; label: string; placeholder: string; kind: 'num' | 'str' | 'bool' }[] = [
  { key: 'displaySizeInch', label: 'Display size (inches)', placeholder: '6.7', kind: 'num' },
  { key: 'displayType', label: 'Display type', placeholder: 'AMOLED', kind: 'str' },
  { key: 'refreshRateHz', label: 'Refresh rate (Hz)', placeholder: '120', kind: 'num' },
  { key: 'resolution', label: 'Resolution', placeholder: '1080 × 2400', kind: 'str' },
  { key: 'processor', label: 'Processor', placeholder: 'Snapdragon 8 Gen 3', kind: 'str' },
  { key: 'rearCamera', label: 'Rear camera', placeholder: '50MP + 12MP + 10MP', kind: 'str' },
  { key: 'frontCamera', label: 'Front camera', placeholder: '32MP', kind: 'str' },
  { key: 'batteryMah', label: 'Battery (mAh)', placeholder: '5000', kind: 'num' },
  { key: 'chargingW', label: 'Charging (W)', placeholder: '45', kind: 'num' },
  { key: 'os', label: 'Operating system', placeholder: 'Android 15', kind: 'str' },
  { key: 'weightG', label: 'Weight (g)', placeholder: '196', kind: 'num' },
  { key: 'sim', label: 'SIM', placeholder: 'Dual nano SIM', kind: 'str' },
  { key: 'expandableStorage', label: 'Expandable storage', placeholder: '', kind: 'bool' },
  { key: 'nfc', label: 'NFC', placeholder: '', kind: 'bool' },
];

type SpecsForm = Partial<Record<keyof ProductSpecs, string>>;

function specsToForm(specs?: ProductSpecs): SpecsForm {
  const form: SpecsForm = {};
  if (!specs) return form;
  for (const { key, kind } of SPEC_FIELDS) {
    const v = specs[key];
    if (v === undefined) continue;
    form[key] = kind === 'bool' ? (v ? 'yes' : 'no') : String(v);
  }
  return form;
}

/** Convert the string form back to typed specs, dropping blank fields. */
function formToSpecs(form: SpecsForm): ProductSpecs {
  const specs: Record<string, unknown> = {};
  for (const { key, kind } of SPEC_FIELDS) {
    const raw = (form[key] ?? '').trim();
    if (!raw) continue;
    specs[key] = kind === 'num' ? Number(raw) : kind === 'bool' ? raw === 'yes' : raw;
  }
  return specs as ProductSpecs;
}

function SpecsFields({ value, onChange }: { value: SpecsForm; onChange: (v: SpecsForm) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {SPEC_FIELDS.map((f) => (
        <Field key={f.key} label={f.label}>
          {f.kind === 'bool' ? (
            <select
              className={cn(inputCls, 'cursor-pointer')}
              value={value[f.key] ?? ''}
              onChange={(e) => onChange({ ...value, [f.key]: e.target.value })}
            >
              <option value="">—</option>
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select>
          ) : (
            <input
              className={inputCls}
              inputMode={f.kind === 'num' ? 'decimal' : undefined}
              placeholder={f.placeholder}
              value={value[f.key] ?? ''}
              onChange={(e) =>
                onChange({
                  ...value,
                  [f.key]: f.kind === 'num' ? e.target.value.replace(/[^\d.]/g, '') : e.target.value,
                })
              }
            />
          )}
        </Field>
      ))}
    </div>
  );
}

/* ----------------------- Store availability editor ----------------------- */

/** A variant's shelf stock per store. Any store with stock > 0 shows up as
 *  available in the customer-facing store-pickup finder. */
function StoreStockEditor({ sku }: { sku: string }) {
  const [rows, setRows] = useState<SkuStoreStockDto[] | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    void storesAdminApi
      .stockBySku(sku)
      .then((r) => {
        setRows(r.data);
        setDrafts(Object.fromEntries(r.data.map((x) => [x.store.id, String(x.stock)])));
      })
      .catch((e) => setErr(e instanceof Error ? e.message : 'Could not load stores'));
  }, [sku]);

  const save = async (storeId: string) => {
    setBusyId(storeId);
    setErr(null);
    try {
      const stock = Number(drafts[storeId] || 0);
      await storesAdminApi.setStock(storeId, sku, stock);
      setRows((rs) => rs?.map((r) => (r.store.id === storeId ? { ...r, stock } : r)) ?? rs);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusyId(null);
    }
  };

  if (err && !rows) return <p className="text-xs text-destructive">{err}</p>;
  if (!rows) return <p className="text-xs text-muted-foreground">Loading stores…</p>;
  if (rows.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        No stores yet — add one under{' '}
        <Link href="/admin/stores" className="text-accent underline">
          Admin → Stores
        </Link>{' '}
        to enable in-store pickup.
      </p>
    );
  }

  return (
    <div className="space-y-1.5">
      {rows.map((r) => {
        const dirty = drafts[r.store.id] !== String(r.stock);
        return (
          <div key={r.store.id} className="flex items-center gap-2 text-sm">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{r.store.name}</p>
              <p className="truncate text-[11px] text-muted-foreground">
                {r.store.city} · {r.store.pincode}
              </p>
            </div>
            {r.stock > 0 ? (
              <Badge variant="primary">pickup enabled</Badge>
            ) : (
              <Badge variant="outline">not stocked</Badge>
            )}
            <input
              className={cn(inputCls, 'w-20 text-right tabular-nums')}
              inputMode="numeric"
              aria-label={`Stock at ${r.store.name}`}
              value={drafts[r.store.id] ?? ''}
              onChange={(e) =>
                setDrafts({ ...drafts, [r.store.id]: e.target.value.replace(/\D/g, '') })
              }
            />
            <Button
              type="button"
              size="sm"
              variant={dirty ? 'primary' : 'outline'}
              onClick={() => void save(r.store.id)}
              disabled={busyId === r.store.id || !dirty}
            >
              {busyId === r.store.id ? 'Saving…' : 'Save'}
            </Button>
          </div>
        );
      })}
      {err && <p className="text-xs text-destructive">{err}</p>}
    </div>
  );
}

/* ----------------------------- Variant editor ----------------------------- */

function VariantRow({ v, onChanged }: { v: VariantDto; onChanged: () => void }) {
  const [price, setPrice] = useState(String(rupees(v.price)));
  const [mrp, setMrp] = useState(String(rupees(v.mrp)));
  const [stock, setStock] = useState(String(v.stock));
  const [showStores, setShowStores] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      await catalogAdminApi.updateVariant(v.id, {
        price: Number(price) * 100,
        mrp: Number(mrp) * 100,
        stock: Number(stock),
      });
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirm(`Delete variant ${v.sku}?`)) return;
    await catalogAdminApi.deleteVariant(v.id);
    onChanged();
  };

  return (
    <li className="rounded-lg border border-border bg-background">
      <div className="flex flex-wrap items-end gap-2 p-2.5">
        <div className="min-w-40 flex-1 self-center">
          <p className="text-sm font-semibold">
            {v.color} · {v.ramGb}/{v.storageGb} GB
          </p>
          <p className="font-mono text-[11px] text-muted-foreground">{v.sku}</p>
        </div>
        <Field label="Price (₹)" className="w-24">
          <input className={inputCls} inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <Field label="MRP (₹)" className="w-24">
          <input className={inputCls} inputMode="numeric" value={mrp} onChange={(e) => setMrp(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <Field label="Warehouse stock" className="w-28">
          <input className={inputCls} inputMode="numeric" value={stock} onChange={(e) => setStock(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <div className="flex items-center gap-2 pb-0.5">
          <Button type="button" size="sm" variant="outline" onClick={save} disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </Button>
          <button
            type="button"
            onClick={remove}
            aria-label={`Delete variant ${v.sku}`}
            className="rounded p-1.5 text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
        {err && <p className="w-full text-xs text-destructive">{err}</p>}
      </div>
      <div className="border-t border-border px-2.5 py-2">
        <button
          type="button"
          onClick={() => setShowStores((s) => !s)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
        >
          <Store className="h-3.5 w-3.5" aria-hidden />
          Store pickup availability
          {showStores ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </button>
        {showStores && (
          <div className="mt-2">
            <StoreStockEditor sku={v.sku} />
          </div>
        )}
      </div>
    </li>
  );
}

function AddVariant({
  productId,
  productSlug,
  onChanged,
}: {
  productId: string;
  productSlug: string;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ sku: '', color: '', ramGb: '', storageGb: '', price: '', mrp: '', stock: '0' });
  const [skuTouched, setSkuTouched] = useState(false);
  const [stores, setStores] = useState<StoreLocationDto[] | null>(null);
  const [showStores, setShowStores] = useState(false);
  const [storeDrafts, setStoreDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Suggest a SKU from the slug + specs until the admin edits it manually.
  const suggestedSku = useMemo(() => {
    if (!f.color || !f.ramGb || !f.storageGb) return '';
    return `${productSlug}-${f.ramGb}-${f.storageGb}-${f.color}`
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }, [productSlug, f.color, f.ramGb, f.storageGb]);
  const sku = skuTouched ? f.sku : suggestedSku;

  useEffect(() => {
    if (!showStores || stores) return;
    void storesAdminApi.list().then((r) => setStores(r.data)).catch(() => setStores([]));
  }, [showStores, stores]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: e.target.value });

  const priceOverMrp = Boolean(f.price && f.mrp && Number(f.price) > Number(f.mrp));
  const incomplete = !sku.trim() || !f.color.trim() || !f.ramGb || !f.storageGb || !f.price || !f.mrp;

  const add = async () => {
    setBusy(true);
    setErr(null);
    try {
      const finalSku = sku.trim();
      await catalogAdminApi.createVariant(productId, {
        sku: finalSku,
        color: f.color.trim(),
        ramGb: Number(f.ramGb),
        storageGb: Number(f.storageGb),
        price: Number(f.price) * 100,
        mrp: Number(f.mrp) * 100,
        stock: Number(f.stock),
      });
      // Per-store pickup stock, applied right after the variant exists.
      for (const [storeId, val] of Object.entries(storeDrafts)) {
        const n = Number(val || 0);
        if (n > 0) await storesAdminApi.setStock(storeId, finalSku, n);
      }
      setF({ sku: '', color: '', ramGb: '', storageGb: '', price: '', mrp: '', stock: '0' });
      setSkuTouched(false);
      setStoreDrafts({});
      setShowStores(false);
      setOpen(false);
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-border p-2.5 text-sm font-medium text-muted-foreground hover:border-primary hover:text-primary"
      >
        <Plus className="h-4 w-4" aria-hidden /> Add variant
      </button>
    );
  }

  return (
    <div className="mt-2 space-y-3 rounded-lg border border-border bg-background p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">New variant</p>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Field label="Color" required>
          <input className={inputCls} value={f.color} onChange={set('color')} placeholder="Midnight Black" />
        </Field>
        <Field label="RAM (GB)" required>
          <input className={inputCls} inputMode="numeric" value={f.ramGb} onChange={(e) => setF({ ...f, ramGb: e.target.value.replace(/\D/g, '') })} placeholder="8" />
        </Field>
        <Field label="Storage (GB)" required>
          <input className={inputCls} inputMode="numeric" value={f.storageGb} onChange={(e) => setF({ ...f, storageGb: e.target.value.replace(/\D/g, '') })} placeholder="128" />
        </Field>
        <Field label="Price (₹)" required hint="What the customer pays">
          <input className={inputCls} inputMode="numeric" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value.replace(/\D/g, '') })} placeholder="14999" />
        </Field>
        <Field label="MRP (₹)" required>
          <input className={inputCls} inputMode="numeric" value={f.mrp} onChange={(e) => setF({ ...f, mrp: e.target.value.replace(/\D/g, '') })} placeholder="17999" />
        </Field>
        <Field label="Warehouse stock">
          <input className={inputCls} inputMode="numeric" value={f.stock} onChange={(e) => setF({ ...f, stock: e.target.value.replace(/\D/g, '') })} />
        </Field>
      </div>
      {priceOverMrp && <p className="text-xs text-destructive">Price must be at most the MRP.</p>}

      <Field label="SKU" required hint={skuTouched ? 'Custom SKU' : 'Auto-generated from the specs — edit to override'}>
        <input
          className={cn(inputCls, 'font-mono')}
          value={sku}
          onChange={(e) => {
            setSkuTouched(true);
            setF({ ...f, sku: e.target.value.toUpperCase() });
          }}
          placeholder="Fill color + RAM + storage first"
        />
      </Field>

      {/* Store availability: opt-in, so the simple case stays simple. */}
      <div className="rounded-lg border border-border p-2.5">
        <button
          type="button"
          onClick={() => setShowStores((s) => !s)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
        >
          <Store className="h-3.5 w-3.5" aria-hidden />
          Also stock this variant in stores (for in-store pickup)
          {showStores ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </button>
        {showStores && (
          <div className="mt-2 space-y-1.5">
            {!stores ? (
              <p className="text-xs text-muted-foreground">Loading stores…</p>
            ) : stores.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No stores yet — add one under{' '}
                <Link href="/admin/stores" className="text-accent underline">
                  Admin → Stores
                </Link>
                .
              </p>
            ) : (
              stores.map((s) => (
                <div key={s.id} className="flex items-center gap-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{s.name}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {s.city} · {s.pincode}
                    </p>
                  </div>
                  <input
                    className={cn(inputCls, 'w-20 text-right tabular-nums')}
                    inputMode="numeric"
                    aria-label={`Stock at ${s.name}`}
                    placeholder="0"
                    value={storeDrafts[s.id] ?? ''}
                    onChange={(e) =>
                      setStoreDrafts({ ...storeDrafts, [s.id]: e.target.value.replace(/\D/g, '') })
                    }
                  />
                </div>
              ))
            )}
            <p className="text-[11px] text-muted-foreground">
              Stores with stock &gt; 0 show this variant as available for store pickup at checkout.
            </p>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Button type="button" size="sm" onClick={add} disabled={busy || incomplete || priceOverMrp}>
          {busy ? 'Adding…' : 'Add variant'}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
      {err && <p className="text-xs text-destructive">{err}</p>}
    </div>
  );
}

/* ----------------------------- Product row ----------------------------- */
function ProductRow({ p, onChanged }: { p: ProductCardDto; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [variants, setVariants] = useState<VariantDto[] | null>(null);
  const [images, setImages] = useState<ProductImage[]>([]);
  const [savingImages, setSavingImages] = useState(false);
  const [specsForm, setSpecsForm] = useState<SpecsForm>({});
  const [savingSpecs, setSavingSpecs] = useState(false);
  const [specsErr, setSpecsErr] = useState<string | null>(null);

  const loadVariants = useCallback(
    () => catalogAdminApi.getProduct(p.slug).then((r) => setVariants(r.data.variants)),
    [p.slug],
  );

  // On first open, load variants + the product's current images/specs together.
  useEffect(() => {
    if (open && variants === null) {
      void catalogAdminApi.getProduct(p.slug).then((r) => {
        setVariants(r.data.variants);
        setImages(r.data.images);
        setSpecsForm(specsToForm(r.data.specs));
      });
    }
  }, [open, variants, p.slug]);

  const saveImages = async () => {
    setSavingImages(true);
    try {
      await catalogAdminApi.updateProduct(p.id, { images });
      onChanged();
    } finally {
      setSavingImages(false);
    }
  };

  const saveSpecs = async () => {
    setSavingSpecs(true);
    setSpecsErr(null);
    try {
      await catalogAdminApi.updateProduct(p.id, { specs: formToSpecs(specsForm) });
      onChanged();
    } catch (e) {
      setSpecsErr(e instanceof Error ? e.message : 'Failed');
    } finally {
      setSavingSpecs(false);
    }
  };

  const del = async () => {
    if (!confirm(`Delete product "${p.title}" and its variants?`)) return;
    await catalogAdminApi.deleteProduct(p.id);
    onChanged();
  };

  return (
    <li className="rounded-xl border border-border bg-card">
      <div className="flex items-center gap-2 p-3">
        <button type="button" onClick={() => setOpen((o) => !o)} className="text-muted-foreground" aria-label="Toggle variants">
          {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{p.title}</p>
          <p className="text-xs text-muted-foreground">
            {p.brand} · {formatInr(p.price)}{' '}
            {p.condition === 'refurbished' && <Badge variant="outline" className="ml-1">refurb {p.refurbGrade}</Badge>}
          </p>
        </div>
        <Badge variant={p.inStock ? 'default' : 'outline'}>{p.inStock ? 'in stock' : 'out'}</Badge>
        <Link href={`/products/${p.slug}`} target="_blank" className="text-xs text-accent hover:underline">view</Link>
        <button type="button" onClick={del} aria-label="Delete product" className="text-muted-foreground hover:text-destructive">
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      {open && (
        <div className="space-y-4 border-t border-border p-3">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Product images</p>
              <Button type="button" size="sm" variant="outline" onClick={saveImages} disabled={savingImages}>
                {savingImages ? 'Saving…' : 'Save images'}
              </Button>
            </div>
            <ProductImagesField images={images} onChange={setImages} alt={p.title} />
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Specifications <span className="normal-case">(PDP & compare)</span>
              </p>
              <Button type="button" size="sm" variant="outline" onClick={saveSpecs} disabled={savingSpecs}>
                {savingSpecs ? 'Saving…' : 'Save specs'}
              </Button>
            </div>
            <SpecsFields value={specsForm} onChange={setSpecsForm} />
            {specsErr && <p className="mt-1 text-xs text-destructive">{specsErr}</p>}
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Variants & inventory</p>
            {variants === null ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : variants.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No variants yet — add the first color / RAM / storage combination below.
              </p>
            ) : (
              <ul className="space-y-2">
                {variants.map((v) => (
                  <VariantRow key={v.id} v={v} onChanged={loadVariants} />
                ))}
              </ul>
            )}
            <AddVariant productId={p.id} productSlug={p.slug} onChanged={loadVariants} />
          </div>
        </div>
      )}
    </li>
  );
}

/* ----------------------------- Create product ----------------------------- */
function CreateProduct({ brands, onChanged }: { brands: BrandDto[]; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: '', slug: '', description: '', brandId: '', condition: 'new', is5g: false });
  const [slugTouched, setSlugTouched] = useState(false);
  const [images, setImages] = useState<ProductImage[]>([]);
  const [specsForm, setSpecsForm] = useState<SpecsForm>({});
  const [showSpecs, setShowSpecs] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const incomplete = !f.title.trim() || !f.slug.trim() || !f.description.trim() || !f.brandId;

  const create = async () => {
    setBusy(true);
    setErr(null);
    try {
      const specs = formToSpecs(specsForm);
      await catalogAdminApi.createProduct({
        title: f.title.trim(),
        slug: f.slug.trim(),
        description: f.description.trim(),
        brandId: f.brandId,
        condition: f.condition as 'new' | 'refurbished',
        is5g: f.is5g,
        images,
        ...(Object.keys(specs).length > 0 ? { specs } : {}),
      });
      setF({ title: '', slug: '', description: '', brandId: '', condition: 'new', is5g: false });
      setSlugTouched(false);
      setImages([]);
      setSpecsForm({});
      setShowSpecs(false);
      setOpen(false);
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <Button type="button" size="sm" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" aria-hidden /> New product
      </Button>
    );
  }

  return (
    <div className="w-full space-y-4 rounded-xl border border-border bg-card p-4">
      <div>
        <h2 className="font-semibold">New product</h2>
        <p className="text-xs text-muted-foreground">
          Create the product first, then open it to add variants (color / RAM / storage) and store availability.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Title" required>
          <input
            className={inputCls}
            value={f.title}
            onChange={(e) =>
              setF({ ...f, title: e.target.value, ...(slugTouched ? {} : { slug: slugify(e.target.value) }) })
            }
            placeholder="Galaxy S24 5G"
          />
        </Field>
        <Field label="URL slug" required hint={slugTouched ? 'Custom slug' : 'Auto-generated from the title — edit to override'}>
          <input
            className={cn(inputCls, 'font-mono')}
            value={f.slug}
            onChange={(e) => {
              setSlugTouched(true);
              setF({ ...f, slug: e.target.value });
            }}
            placeholder="galaxy-s24-5g"
          />
        </Field>
        <Field label="Brand" required>
          <select className={cn(inputCls, 'cursor-pointer')} value={f.brandId} onChange={(e) => setF({ ...f, brandId: e.target.value })}>
            <option value="">Choose a brand…</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Condition">
          <div className="flex items-center gap-2">
            <select className={cn(inputCls, 'cursor-pointer')} value={f.condition} onChange={(e) => setF({ ...f, condition: e.target.value })}>
              <option value="new">New</option>
              <option value="refurbished">Refurbished</option>
            </select>
            <label className="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-input px-3 text-sm">
              <input type="checkbox" className="cursor-pointer accent-[hsl(var(--primary))]" checked={f.is5g} onChange={(e) => setF({ ...f, is5g: e.target.checked })} />
              5G
            </label>
          </div>
        </Field>
      </div>

      <Field label="Description" required>
        <textarea
          className={cn(inputCls, 'h-20 py-2')}
          value={f.description}
          onChange={(e) => setF({ ...f, description: e.target.value })}
          placeholder="Key specs, what's in the box, and why it's worth buying."
        />
      </Field>

      <div>
        <p className="mb-1 text-xs font-medium text-muted-foreground">Product images</p>
        <ProductImagesField images={images} onChange={setImages} alt={f.title} />
      </div>

      {/* Specs power the PDP table and the compare page — opt-in section. */}
      <div className="rounded-lg border border-border p-2.5">
        <button
          type="button"
          onClick={() => setShowSpecs((s) => !s)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
        >
          Specifications — display, processor, camera, battery (used for compare)
          {showSpecs ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </button>
        {showSpecs && (
          <div className="mt-2">
            <SpecsFields value={specsForm} onChange={setSpecsForm} />
          </div>
        )}
      </div>

      {f.condition === 'refurbished' && (
        <p className="rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-600">
          Refurbished products need refurb details — create via CSV import or the buyback intake flow for the full 40-point report.
        </p>
      )}

      <div className="flex items-center gap-2 border-t border-border pt-3">
        <Button type="button" size="sm" onClick={create} disabled={busy || incomplete}>
          {busy ? 'Creating…' : 'Create product'}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
        {err && <p className="text-xs text-destructive">{err}</p>}
      </div>
    </div>
  );
}

/* ----------------------------- CSV import ----------------------------- */
function CsvImport() {
  const [report, setReport] = useState<ImportReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState('');

  const onFile = async (file: File) => {
    setBusy(true);
    setErr(null);
    setReport(null);
    setName(file.name);
    try {
      const r = await catalogAdminApi.importCsv(file);
      setReport(r.data);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Import failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-dashed border-border bg-card p-6 text-center">
        <Upload className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden />
        <p className="mt-2 text-sm text-muted-foreground">
          Upload a product <b>CSV or Excel (.xlsx)</b> file. One row per variant; rows sharing a
          slug group into one product. Core columns: slug, title, description, brandSlug,
          categorySlug, condition, is5g, tags, color, ramGb, storageGb, mrp, price, stock, sku —
          plus optional spec columns (processor, batteryMah, rearCamera…) and refurb columns
          (refurbGrade, warrantyDays, checkReport). Sample files live in the repo&apos;s{' '}
          <code className="rounded bg-muted px-1">csv/</code> folder.
        </p>
        <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground">
          {busy ? 'Importing…' : 'Choose CSV / Excel'}
          <input
            type="file"
            accept=".csv,text/csv,.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            className="hidden"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void onFile(file);
              e.target.value = '';
            }}
          />
        </label>
        {name && <p className="mt-2 text-xs text-muted-foreground">{name}</p>}
      </div>

      {err && (
        <div className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
          <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-hidden />
          <div>
            <p className="font-semibold text-destructive">No data was added</p>
            <p className="mt-0.5 text-muted-foreground">
              {err}. Check the file matches the sample format and upload it again.
            </p>
          </div>
        </div>
      )}

      {report && (() => {
        const added = report.importedProducts > 0 || report.importedVariants > 0;
        const allOk = added && report.failedRows === 0;
        return (
          <div
            className={cn(
              'rounded-xl border p-4',
              allOk
                ? 'border-primary/40 bg-primary/5'
                : added
                  ? 'border-amber-500/40 bg-amber-500/5'
                  : 'border-destructive/40 bg-destructive/5',
            )}
          >
            <p className="flex items-center gap-2 text-sm font-semibold">
              {allOk ? (
                <>
                  <CheckCircle2 className="h-5 w-5 text-primary" aria-hidden />
                  <span className="text-primary">Data added successfully — everything is live in the catalog.</span>
                </>
              ) : added ? (
                <>
                  <AlertTriangle className="h-5 w-5 text-amber-600" aria-hidden />
                  <span className="text-amber-600">
                    Partially added — {report.failedRows} row{report.failedRows > 1 ? 's' : ''} did
                    not go in. Fix the rows below and upload the file again.
                  </span>
                </>
              ) : (
                <>
                  <XCircle className="h-5 w-5 text-destructive" aria-hidden />
                  <span className="text-destructive">
                    No data was added — every row failed. Fix the errors below and upload again.
                  </span>
                </>
              )}
            </p>
            <div className="mt-2 flex flex-wrap gap-4 text-sm">
              <span>Products added: <b>{report.importedProducts}</b></span>
              <span>Variants added: <b>{report.importedVariants}</b></span>
              <span className={report.failedRows > 0 ? 'text-destructive' : ''}>
                Failed rows: <b>{report.failedRows}</b>
              </span>
            </div>
            {report.errors.length > 0 && (
              <div className="mt-3">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  What went wrong, row by row
                </p>
                <ul className="space-y-1 text-sm">
                  {report.errors.map((e, i) => (
                    <li key={i} className="rounded border border-destructive/30 bg-destructive/5 px-2 py-1">
                      <span className="font-mono text-xs">row {e.row}</span> — {e.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}

/* ----------------------------- Main ----------------------------- */
export function CatalogAdminView() {
  const [tab, setTab] = useState<'products' | 'import'>('products');
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [products, setProducts] = useState<ProductCardDto[]>([]);
  const [brands, setBrands] = useState<BrandDto[]>([]);
  const [loading, setLoading] = useState(false);

  // Debounce the search box so typing doesn't fire a request per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => clearTimeout(timer);
  }, [q]);

  const load = useCallback(() => {
    setLoading(true);
    const query = new URLSearchParams({ limit: '50', ...(debouncedQ ? { q: debouncedQ } : {}) }).toString();
    catalogAdminApi
      .listProducts(query)
      .then((r) => setProducts(r.data))
      .finally(() => setLoading(false));
  }, [debouncedQ]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    catalogAdminApi.listBrands().then((r) => setBrands(r.data)).catch(() => setBrands([]));
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">Catalog</h1>
      </div>

      <div className="flex gap-2">
        {(['products', 'import'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              'cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium',
              tab === t ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
            )}
          >
            {t === 'products' ? 'Products & inventory' : 'Bulk import (CSV / Excel)'}
          </button>
        ))}
      </div>

      {tab === 'products' ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <input
              className={cn(inputCls, 'w-56')}
              placeholder="Search products…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <CreateProduct brands={brands} onChanged={load} />
          </div>
          {loading ? (
            <p className="py-8 text-center text-muted-foreground">Loading…</p>
          ) : products.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">No products.</p>
          ) : (
            <ul className="space-y-2">
              {products.map((p) => (
                <ProductRow key={p.id} p={p} onChanged={load} />
              ))}
            </ul>
          )}
        </>
      ) : (
        <CsvImport />
      )}
    </div>
  );
}
