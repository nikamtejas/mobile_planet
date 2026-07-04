'use client';

import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Trash2 } from 'lucide-react';
import { brandApi, categoryApi, cmsAdminApi } from '@/lib/client-api';
import { ImageUpload } from './image-upload';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { BannerDto, BrandDto, CategoryDto, CmsGroup, CmsSectionDto } from '@mobile-planet/types';

const inputCls =
  'h-9 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';
const GROUPS: CmsGroup[] = ['price', 'use', 'feature'];

/** The taxonomy both pickers share, loaded once for the whole page. */
type Picks = { categories: CategoryDto[]; brands: BrandDto[] };

/* ------------------- Section filters (no query writing) ------------------- */

const SORTS = [
  { value: '', label: 'Featured' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'newest', label: 'Newest first' },
  { value: 'rating', label: 'Top rated' },
  { value: 'discount', label: 'Biggest discount' },
] as const;

type Filters = {
  category: string;
  brand: string;
  condition: '' | 'new' | 'refurbished';
  is5g: boolean;
  minPrice: string; // rupees, as typed
  maxPrice: string;
  sort: string;
};

/** Read an existing query string back into the dropdowns. */
function parseQuery(query: string): Filters {
  const p = new URLSearchParams(query);
  const rupees = (v: string | null): string => (v && Number(v) > 0 ? String(Number(v) / 100) : '');
  const cond = p.get('condition');
  return {
    category: p.get('category') ?? '',
    brand: p.get('brand') ?? '',
    condition: cond === 'new' || cond === 'refurbished' ? cond : '',
    is5g: p.get('is5g') === 'true',
    minPrice: rupees(p.get('minPrice')),
    maxPrice: rupees(p.get('maxPrice')),
    sort: p.get('sort') ?? '',
  };
}

function buildQuery(f: Filters): string {
  const p = new URLSearchParams();
  if (f.category) p.set('category', f.category);
  if (f.brand) p.set('brand', f.brand);
  if (f.condition) p.set('condition', f.condition);
  if (f.is5g) p.set('is5g', 'true');
  if (f.minPrice && Number(f.minPrice) > 0) p.set('minPrice', String(Number(f.minPrice) * 100));
  if (f.maxPrice && Number(f.maxPrice) > 0) p.set('maxPrice', String(Number(f.maxPrice) * 100));
  if (f.sort) p.set('sort', f.sort);
  return p.toString();
}

/** Pick which phones a section shows with plain dropdowns — the query string
 *  is generated behind the scenes (and previewable on the live site). */
function SectionFilters({
  value,
  onChange,
  picks,
}: {
  value: string;
  onChange: (query: string) => void;
  picks: Picks;
}) {
  const [f, setF] = useState<Filters>(() => parseQuery(value));
  const up = (patch: Partial<Filters>) => {
    const next = { ...f, ...patch };
    setF(next);
    onChange(buildQuery(next));
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <select className={cn(inputCls, 'cursor-pointer')} value={f.category} onChange={(e) => up({ category: e.target.value })} aria-label="Category">
          <option value="">All categories</option>
          {picks.categories.map((c) => (
            <option key={c.id} value={c.slug}>{c.name}</option>
          ))}
        </select>
        <select className={cn(inputCls, 'cursor-pointer')} value={f.brand} onChange={(e) => up({ brand: e.target.value })} aria-label="Brand">
          <option value="">All brands</option>
          {picks.brands.map((b) => (
            <option key={b.id} value={b.slug}>{b.name}</option>
          ))}
        </select>
        <select
          className={cn(inputCls, 'cursor-pointer')}
          value={f.condition}
          onChange={(e) => up({ condition: e.target.value as Filters['condition'] })}
          aria-label="Condition"
        >
          <option value="">New & refurbished</option>
          <option value="new">New only</option>
          <option value="refurbished">Refurbished only</option>
        </select>
        <label className="flex cursor-pointer items-center gap-1.5 text-sm">
          <input type="checkbox" className="cursor-pointer accent-[hsl(var(--primary))]" checked={f.is5g} onChange={(e) => up({ is5g: e.target.checked })} />
          5G only
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input className={cn(inputCls, 'w-28')} inputMode="numeric" placeholder="Min price ₹" value={f.minPrice} onChange={(e) => up({ minPrice: e.target.value.replace(/\D/g, '') })} aria-label="Minimum price in rupees" />
        <input className={cn(inputCls, 'w-28')} inputMode="numeric" placeholder="Max price ₹" value={f.maxPrice} onChange={(e) => up({ maxPrice: e.target.value.replace(/\D/g, '') })} aria-label="Maximum price in rupees" />
        <select className={cn(inputCls, 'cursor-pointer')} value={f.sort} onChange={(e) => up({ sort: e.target.value })} aria-label="Sort order">
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>Show {s.label.toLowerCase()}</option>
          ))}
        </select>
        <a
          href={`/search?${buildQuery(f)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
        >
          <ExternalLink className="h-3.5 w-3.5" /> Preview these phones
        </a>
      </div>
    </div>
  );
}

/* --------------------- Banner link (no URL writing) --------------------- */

type LinkKind = 'none' | 'all' | 'category' | 'brand' | 'custom';

function parseHref(href: string): { kind: LinkKind; slug: string } {
  if (!href) return { kind: 'none', slug: '' };
  if (href === '/search') return { kind: 'all', slug: '' };
  if (href.startsWith('/category/')) return { kind: 'category', slug: href.slice('/category/'.length) };
  if (href.startsWith('/brand/')) return { kind: 'brand', slug: href.slice('/brand/'.length) };
  return { kind: 'custom', slug: href };
}

/** Choose where the banner button goes from a list, not by typing a URL. */
function LinkPicker({
  value,
  onChange,
  picks,
}: {
  value: string;
  onChange: (href: string) => void;
  picks: Picks;
}) {
  const [{ kind, slug }, setState] = useState(() => parseHref(value));

  const apply = (nextKind: LinkKind, nextSlug: string) => {
    setState({ kind: nextKind, slug: nextSlug });
    const href =
      nextKind === 'none' ? '' :
      nextKind === 'all' ? '/search' :
      nextKind === 'category' ? (nextSlug ? `/category/${nextSlug}` : '') :
      nextKind === 'brand' ? (nextSlug ? `/brand/${nextSlug}` : '') :
      nextSlug;
    onChange(href);
  };

  return (
    <span className="flex flex-wrap items-center gap-2">
      <select
        className={cn(inputCls, 'cursor-pointer')}
        value={kind}
        onChange={(e) => apply(e.target.value as LinkKind, '')}
        aria-label="Button destination"
      >
        <option value="none">Button goes to…</option>
        <option value="all">All phones</option>
        <option value="category">A category</option>
        <option value="brand">A brand</option>
        <option value="custom">Custom link</option>
      </select>
      {kind === 'category' && (
        <select className={cn(inputCls, 'cursor-pointer')} value={slug} onChange={(e) => apply('category', e.target.value)} aria-label="Category">
          <option value="">Choose a category…</option>
          {picks.categories.map((c) => (
            <option key={c.id} value={c.slug}>{c.name}</option>
          ))}
        </select>
      )}
      {kind === 'brand' && (
        <select className={cn(inputCls, 'cursor-pointer')} value={slug} onChange={(e) => apply('brand', e.target.value)} aria-label="Brand">
          <option value="">Choose a brand…</option>
          {picks.brands.map((b) => (
            <option key={b.id} value={b.slug}>{b.name}</option>
          ))}
        </select>
      )}
      {kind === 'custom' && (
        <input className={cn(inputCls, 'w-56')} placeholder="/products/galaxy-s24-5g" value={slug} onChange={(e) => apply('custom', e.target.value)} aria-label="Custom link" />
      )}
    </span>
  );
}

/* ----------------------------- Banners ----------------------------- */
function BannerRow({ b, picks, onChanged }: { b: BannerDto; picks: Picks; onChanged: () => void }) {
  const [f, setF] = useState({
    title: b.title,
    subtitle: b.subtitle ?? '',
    imageUrl: b.imageUrl ?? '',
    ctaText: b.ctaText ?? '',
    ctaHref: b.ctaHref ?? '',
    order: String(b.order),
  });
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await cmsAdminApi.updateBanner(b.id, {
        title: f.title,
        subtitle: f.subtitle,
        imageUrl: f.imageUrl || undefined,
        ctaText: f.ctaText,
        ctaHref: f.ctaHref,
        order: Number(f.order) || 0,
      });
      onChanged();
    } finally {
      setBusy(false);
    }
  };
  const toggle = async () => { await cmsAdminApi.updateBanner(b.id, { active: !b.active }); onChanged(); };
  const remove = async () => { if (confirm('Delete banner?')) { await cmsAdminApi.removeBanner(b.id); onChanged(); } };

  return (
    <li className="space-y-2 rounded-xl border border-border bg-card p-3">
      <div className="flex items-center gap-2">
        <input className={cn(inputCls, 'flex-1')} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <input className={cn(inputCls, 'w-16')} inputMode="numeric" title="Display order" value={f.order} onChange={(e) => setF({ ...f, order: e.target.value.replace(/\D/g, '') })} />
        <Badge variant={b.active ? 'success' : 'outline'}>{b.active ? 'live' : 'off'}</Badge>
      </div>
      <input className={cn(inputCls, 'w-full')} placeholder="Subtitle" value={f.subtitle} onChange={(e) => setF({ ...f, subtitle: e.target.value })} />
      <ImageUpload value={f.imageUrl || undefined} onChange={(url) => setF({ ...f, imageUrl: url ?? '' })} label="banner image" />
      <div className="flex flex-wrap items-center gap-2">
        <input className={cn(inputCls, 'w-40')} placeholder="Button text" value={f.ctaText} onChange={(e) => setF({ ...f, ctaText: e.target.value })} />
        <LinkPicker value={f.ctaHref} onChange={(ctaHref) => setF({ ...f, ctaHref })} picks={picks} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={save} disabled={busy}>Save</Button>
        <Button type="button" size="sm" variant="outline" onClick={toggle}>{b.active ? 'Unpublish' : 'Publish'}</Button>
        <button type="button" onClick={remove} aria-label="Delete" className="text-muted-foreground hover:text-destructive">
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </li>
  );
}

function AddBanner({ onChanged }: { onChanged: () => void }) {
  const [title, setTitle] = useState('');
  const add = async () => {
    if (!title.trim()) return;
    await cmsAdminApi.createBanner({ title: title.trim(), order: 0, active: true });
    setTitle('');
    onChanged();
  };
  return (
    <div className="flex gap-2">
      <input className={cn(inputCls, 'flex-1')} placeholder="New banner title…" value={title} onChange={(e) => setTitle(e.target.value)} />
      <Button type="button" size="sm" onClick={add}>Add banner</Button>
    </div>
  );
}

/* ----------------------------- Sections ----------------------------- */
function SectionRow({ s, picks, onChanged }: { s: CmsSectionDto; picks: Picks; onChanged: () => void }) {
  const [f, setF] = useState({ title: s.title, subtitle: s.subtitle ?? '', query: s.query, order: String(s.order) });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await cmsAdminApi.updateSection(s.id, { title: f.title, subtitle: f.subtitle, query: f.query, order: Number(f.order) || 0 });
      onChanged();
    } finally {
      setBusy(false);
    }
  };
  const toggle = async () => { await cmsAdminApi.updateSection(s.id, { active: !s.active }); onChanged(); };
  const remove = async () => { if (confirm('Delete section?')) { await cmsAdminApi.removeSection(s.id); onChanged(); } };

  return (
    <li className="space-y-2 rounded-xl border border-border bg-card p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <input className={cn(inputCls, 'w-44')} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <input className={cn(inputCls, 'w-44')} placeholder="Subtitle (optional)" value={f.subtitle} onChange={(e) => setF({ ...f, subtitle: e.target.value })} />
        <input className={cn(inputCls, 'w-14')} inputMode="numeric" title="Display order" value={f.order} onChange={(e) => setF({ ...f, order: e.target.value.replace(/\D/g, '') })} />
        <Badge variant={s.active ? 'success' : 'outline'}>{s.active ? 'on' : 'off'}</Badge>
        <Button type="button" size="sm" onClick={save} disabled={busy}>Save</Button>
        <Button type="button" size="sm" variant="outline" onClick={toggle}>{s.active ? 'Hide' : 'Show'}</Button>
        <button type="button" onClick={remove} aria-label="Delete" className="text-muted-foreground hover:text-destructive">
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      <SectionFilters value={f.query} onChange={(query) => setF({ ...f, query })} picks={picks} />
    </li>
  );
}

function AddSection({ group, picks, onChanged }: { group: CmsGroup; picks: Picks; onChanged: () => void }) {
  const [f, setF] = useState({ title: '', query: '' });
  const add = async () => {
    if (!f.title.trim() || !f.query) return;
    await cmsAdminApi.createSection({ group, title: f.title.trim(), query: f.query, order: 99, active: true });
    setF({ title: '', query: '' });
    onChanged();
  };
  return (
    <div className="space-y-2 rounded-xl border border-dashed border-border p-3">
      <input className={cn(inputCls, 'w-64')} placeholder="New section title…" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <SectionFilters value={f.query} onChange={(query) => setF({ ...f, query })} picks={picks} />
      <p className="text-xs text-muted-foreground">Pick at least one filter above so the section has a theme.</p>
      <Button type="button" size="sm" onClick={add} disabled={!f.title.trim() || !f.query}>
        Add to {group}
      </Button>
    </div>
  );
}

export function CmsAdminView() {
  const [tab, setTab] = useState<'banners' | 'sections'>('banners');
  const [banners, setBanners] = useState<BannerDto[]>([]);
  const [sections, setSections] = useState<CmsSectionDto[]>([]);
  const [picks, setPicks] = useState<Picks>({ categories: [], brands: [] });

  const loadBanners = useCallback(() => cmsAdminApi.listBanners().then((r) => setBanners(r.data)), []);
  const loadSections = useCallback(() => cmsAdminApi.listSections().then((r) => setSections(r.data)), []);
  useEffect(() => {
    void loadBanners();
    void loadSections();
    void Promise.all([categoryApi.list(), brandApi.list()]).then(([c, b]) =>
      setPicks({ categories: c.data, brands: b.data }),
    );
  }, [loadBanners, loadSections]);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">Content (CMS)</h1>
      <div className="flex gap-2">
        {(['banners', 'sections'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn('cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium', tab === t ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')}
          >
            {t === 'banners' ? 'Home banners' : 'Shop-by sections'}
          </button>
        ))}
      </div>

      {tab === 'banners' ? (
        <div className="space-y-3">
          <AddBanner onChanged={loadBanners} />
          <ul className="space-y-2">
            {banners.map((b) => (
              <BannerRow key={b.id} b={b} picks={picks} onChanged={loadBanners} />
            ))}
          </ul>
        </div>
      ) : (
        <div className="space-y-6">
          {GROUPS.map((g) => (
            <section key={g} className="space-y-2">
              <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">Shop by {g}</h2>
              <ul className="space-y-2">
                {sections.filter((s) => s.group === g).map((s) => (
                  <SectionRow key={s.id} s={s} picks={picks} onChanged={loadSections} />
                ))}
              </ul>
              <AddSection group={g} picks={picks} onChanged={loadSections} />
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
