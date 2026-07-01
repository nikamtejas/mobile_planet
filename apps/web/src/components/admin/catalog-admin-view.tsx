'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronRight, ImagePlus, Trash2, Upload, X } from 'lucide-react';
import { catalogAdminApi } from '@/lib/client-api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatInr } from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
  BrandDto,
  ImportReport,
  ProductCardDto,
  ProductImage,
  VariantDto,
} from '@mobile-planet/types';

const inputCls =
  'h-9 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';
const rupees = (paise: number) => Math.round(paise / 100);

/* ----------------------------- Variant editor ----------------------------- */
function VariantRow({ v, onChanged }: { v: VariantDto; onChanged: () => void }) {
  const [price, setPrice] = useState(String(rupees(v.price)));
  const [mrp, setMrp] = useState(String(rupees(v.mrp)));
  const [stock, setStock] = useState(String(v.stock));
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
    <li className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background p-2 text-sm">
      <span className="min-w-40 flex-1 font-medium">
        {v.color} · {v.ramGb}/{v.storageGb}GB <span className="text-xs text-muted-foreground">({v.sku})</span>
      </span>
      <label className="flex items-center gap-1">
        ₹<input className={cn(inputCls, 'w-20')} inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))} />
      </label>
      <label className="flex items-center gap-1 text-muted-foreground">
        mrp<input className={cn(inputCls, 'w-20')} inputMode="numeric" value={mrp} onChange={(e) => setMrp(e.target.value.replace(/\D/g, ''))} />
      </label>
      <label className="flex items-center gap-1">
        stock<input className={cn(inputCls, 'w-16')} inputMode="numeric" value={stock} onChange={(e) => setStock(e.target.value.replace(/\D/g, ''))} />
      </label>
      <Button type="button" size="sm" variant="outline" onClick={save} disabled={busy}>Save</Button>
      <button type="button" onClick={remove} aria-label="Delete variant" className="text-muted-foreground hover:text-destructive">
        <Trash2 className="h-4 w-4" />
      </button>
      {err && <span className="w-full text-xs text-destructive">{err}</span>}
    </li>
  );
}

function AddVariant({ productId, onChanged }: { productId: string; onChanged: () => void }) {
  const [f, setF] = useState({ sku: '', color: '', ramGb: '', storageGb: '', price: '', mrp: '', stock: '0' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const add = async () => {
    setBusy(true);
    setErr(null);
    try {
      await catalogAdminApi.createVariant(productId, {
        sku: f.sku.trim(),
        color: f.color.trim(),
        ramGb: Number(f.ramGb),
        storageGb: Number(f.storageGb),
        price: Number(f.price) * 100,
        mrp: Number(f.mrp) * 100,
        stock: Number(f.stock),
      });
      setF({ sku: '', color: '', ramGb: '', storageGb: '', price: '', mrp: '', stock: '0' });
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-border p-2 text-sm">
      <input className={cn(inputCls, 'w-32')} placeholder="SKU" value={f.sku} onChange={set('sku')} />
      <input className={cn(inputCls, 'w-24')} placeholder="Color" value={f.color} onChange={set('color')} />
      <input className={cn(inputCls, 'w-16')} placeholder="RAM" inputMode="numeric" value={f.ramGb} onChange={set('ramGb')} />
      <input className={cn(inputCls, 'w-16')} placeholder="GB" inputMode="numeric" value={f.storageGb} onChange={set('storageGb')} />
      <input className={cn(inputCls, 'w-20')} placeholder="₹Price" inputMode="numeric" value={f.price} onChange={set('price')} />
      <input className={cn(inputCls, 'w-20')} placeholder="₹MRP" inputMode="numeric" value={f.mrp} onChange={set('mrp')} />
      <input className={cn(inputCls, 'w-16')} placeholder="Stock" inputMode="numeric" value={f.stock} onChange={set('stock')} />
      <Button type="button" size="sm" onClick={add} disabled={busy}>Add variant</Button>
      {err && <span className="w-full text-xs text-destructive">{err}</span>}
    </div>
  );
}

/* ----------------------------- Product row ----------------------------- */
function ProductRow({ p, onChanged }: { p: ProductCardDto; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [variants, setVariants] = useState<VariantDto[] | null>(null);

  const loadVariants = useCallback(() => {
    catalogAdminApi.getProduct(p.slug).then((r) => setVariants(r.data.variants));
  }, [p.slug]);

  useEffect(() => {
    if (open && variants === null) loadVariants();
  }, [open, variants, loadVariants]);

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
        <div className="border-t border-border p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Variants & inventory</p>
          {variants === null ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : (
            <ul className="space-y-2">
              {variants.map((v) => (
                <VariantRow key={v.id} v={v} onChanged={loadVariants} />
              ))}
            </ul>
          )}
          <AddVariant productId={p.id} onChanged={loadVariants} />
        </div>
      )}
    </li>
  );
}

/* ----------------------------- Create product ----------------------------- */
function CreateProduct({ brands, onChanged }: { brands: BrandDto[]; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: '', slug: '', description: '', brandId: '', condition: 'new', is5g: false });
  const [image, setImage] = useState<ProductImage | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setErr(null);
    try {
      const r = await catalogAdminApi.upload(file);
      // Build conditionally: exactOptionalPropertyTypes forbids explicit undefined.
      const img: ProductImage = { url: r.data.url };
      if (r.data.width) img.width = r.data.width;
      if (r.data.height) img.height = r.data.height;
      setImage(img);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Image upload failed');
    } finally {
      setUploading(false);
    }
  };

  const create = async () => {
    setBusy(true);
    setErr(null);
    try {
      const alt = f.title.trim();
      await catalogAdminApi.createProduct({
        title: f.title.trim(),
        slug: f.slug.trim(),
        description: f.description.trim(),
        brandId: f.brandId,
        condition: f.condition as 'new' | 'refurbished',
        is5g: f.is5g,
        images: image ? [{ ...image, ...(alt ? { alt } : {}) }] : [],
      });
      setF({ title: '', slug: '', description: '', brandId: '', condition: 'new', is5g: false });
      setImage(null);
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
        + New product
      </Button>
    );
  }

  return (
    <div className="space-y-2 rounded-xl border border-border bg-card p-4">
      <div className="grid gap-2 sm:grid-cols-2">
        <input className={inputCls} placeholder="Title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <input className={inputCls} placeholder="slug-like-this" value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} />
      </div>
      <textarea className={cn(inputCls, 'h-16 w-full py-1')} placeholder="Description" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      <div className="flex items-center gap-3">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input px-3 py-2 text-sm hover:bg-muted">
          <ImagePlus className="h-4 w-4" aria-hidden />
          {uploading ? 'Uploading…' : image ? 'Change image' : 'Add image'}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              void onFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        {image && (
          <span className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image.url} alt="" className="h-12 w-12 rounded border border-border object-cover" />
            <button
              type="button"
              onClick={() => setImage(null)}
              aria-label="Remove image"
              className="absolute -right-1.5 -top-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-destructive-foreground"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select className={cn(inputCls, 'cursor-pointer')} value={f.brandId} onChange={(e) => setF({ ...f, brandId: e.target.value })}>
          <option value="">Brand…</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
        <select className={cn(inputCls, 'cursor-pointer')} value={f.condition} onChange={(e) => setF({ ...f, condition: e.target.value })}>
          <option value="new">new</option>
          <option value="refurbished">refurbished</option>
        </select>
        <label className="flex cursor-pointer items-center gap-1 text-sm">
          <input type="checkbox" checked={f.is5g} onChange={(e) => setF({ ...f, is5g: e.target.checked })} /> 5G
        </label>
        <Button type="button" size="sm" onClick={create} disabled={busy || uploading || !f.brandId}>Create</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
      {f.condition === 'refurbished' && (
        <p className="text-xs text-amber-600">Tip: refurbished products need refurb details — create via CSV import or the buyback intake flow for the full 40-point report.</p>
      )}
      {err && <p className="text-xs text-destructive">{err}</p>}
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
          Upload a product CSV. Columns: slug, title, description, brandSlug, categorySlug, condition, is5g, tags, color, ramGb, storageGb, mrp, price, stock, sku.
        </p>
        <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground">
          {busy ? 'Importing…' : 'Choose CSV'}
          <input
            type="file"
            accept=".csv,text/csv"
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

      {err && <p className="text-sm text-destructive">{err}</p>}

      {report && (
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap gap-4 text-sm">
            <span>✓ Products: <b>{report.importedProducts}</b></span>
            <span>✓ Variants: <b>{report.importedVariants}</b></span>
            <span className={report.failedRows > 0 ? 'text-destructive' : ''}>
              ✗ Failed rows: <b>{report.failedRows}</b>
            </span>
          </div>
          {report.errors.length > 0 && (
            <div className="mt-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Row errors</p>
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
      )}
    </div>
  );
}

/* ----------------------------- Main ----------------------------- */
export function CatalogAdminView() {
  const [tab, setTab] = useState<'products' | 'import'>('products');
  const [q, setQ] = useState('');
  const [products, setProducts] = useState<ProductCardDto[]>([]);
  const [brands, setBrands] = useState<BrandDto[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    const query = new URLSearchParams({ limit: '50', ...(q ? { q } : {}) }).toString();
    catalogAdminApi
      .listProducts(query)
      .then((r) => setProducts(r.data))
      .finally(() => setLoading(false));
  }, [q]);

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
            {t === 'products' ? 'Products & inventory' : 'CSV bulk import'}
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
