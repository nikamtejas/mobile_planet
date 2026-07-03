'use client';

import { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { cmsAdminApi } from '@/lib/client-api';
import { ImageUpload } from './image-upload';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { BannerDto, CmsGroup, CmsSectionDto } from '@mobile-planet/types';

const inputCls =
  'h-9 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';
const GROUPS: CmsGroup[] = ['price', 'use', 'feature'];

/* ----------------------------- Banners ----------------------------- */
function BannerRow({ b, onChanged }: { b: BannerDto; onChanged: () => void }) {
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
        <input className={cn(inputCls, 'w-16')} inputMode="numeric" value={f.order} onChange={(e) => setF({ ...f, order: e.target.value.replace(/\D/g, '') })} />
        <Badge variant={b.active ? 'success' : 'outline'}>{b.active ? 'live' : 'off'}</Badge>
      </div>
      <input className={cn(inputCls, 'w-full')} placeholder="Subtitle" value={f.subtitle} onChange={(e) => setF({ ...f, subtitle: e.target.value })} />
      <ImageUpload value={f.imageUrl || undefined} onChange={(url) => setF({ ...f, imageUrl: url ?? '' })} label="banner image" />
      <div className="flex flex-wrap gap-2">
        <input className={cn(inputCls, 'w-40')} placeholder="CTA text" value={f.ctaText} onChange={(e) => setF({ ...f, ctaText: e.target.value })} />
        <input className={cn(inputCls, 'w-56')} placeholder="CTA href" value={f.ctaHref} onChange={(e) => setF({ ...f, ctaHref: e.target.value })} />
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
function SectionRow({ s, onChanged }: { s: CmsSectionDto; onChanged: () => void }) {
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
    <li className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-2 text-sm">
      <input className={cn(inputCls, 'w-40')} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <input className={cn(inputCls, 'w-40')} placeholder="subtitle" value={f.subtitle} onChange={(e) => setF({ ...f, subtitle: e.target.value })} />
      <input className={cn(inputCls, 'w-56 font-mono text-xs')} placeholder="query e.g. category=budget&sort=price_asc" value={f.query} onChange={(e) => setF({ ...f, query: e.target.value })} />
      <input className={cn(inputCls, 'w-14')} inputMode="numeric" value={f.order} onChange={(e) => setF({ ...f, order: e.target.value.replace(/\D/g, '') })} />
      <Badge variant={s.active ? 'success' : 'outline'}>{s.active ? 'on' : 'off'}</Badge>
      <Button type="button" size="sm" onClick={save} disabled={busy}>Save</Button>
      <Button type="button" size="sm" variant="outline" onClick={toggle}>{s.active ? 'Hide' : 'Show'}</Button>
      <button type="button" onClick={remove} aria-label="Delete" className="text-muted-foreground hover:text-destructive">
        <Trash2 className="h-4 w-4" />
      </button>
    </li>
  );
}

function AddSection({ group, onChanged }: { group: CmsGroup; onChanged: () => void }) {
  const [f, setF] = useState({ title: '', query: '' });
  const add = async () => {
    if (!f.title.trim() || !f.query.trim()) return;
    await cmsAdminApi.createSection({ group, title: f.title.trim(), query: f.query.trim(), order: 99, active: true });
    setF({ title: '', query: '' });
    onChanged();
  };
  return (
    <div className="flex flex-wrap gap-2 rounded-lg border border-dashed border-border p-2">
      <input className={cn(inputCls, 'w-40')} placeholder="Title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <input className={cn(inputCls, 'w-56 font-mono text-xs')} placeholder="query" value={f.query} onChange={(e) => setF({ ...f, query: e.target.value })} />
      <Button type="button" size="sm" onClick={add}>Add to {group}</Button>
    </div>
  );
}

export function CmsAdminView() {
  const [tab, setTab] = useState<'banners' | 'sections'>('banners');
  const [banners, setBanners] = useState<BannerDto[]>([]);
  const [sections, setSections] = useState<CmsSectionDto[]>([]);

  const loadBanners = useCallback(() => cmsAdminApi.listBanners().then((r) => setBanners(r.data)), []);
  const loadSections = useCallback(() => cmsAdminApi.listSections().then((r) => setSections(r.data)), []);
  useEffect(() => { void loadBanners(); void loadSections(); }, [loadBanners, loadSections]);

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
              <BannerRow key={b.id} b={b} onChanged={loadBanners} />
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
                  <SectionRow key={s.id} s={s} onChanged={loadSections} />
                ))}
              </ul>
              <AddSection group={g} onChanged={loadSections} />
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
