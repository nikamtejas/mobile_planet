'use client';

import { useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import type { BrandDto, CategoryDto } from '@mobile-planet/types';

const RAM_OPTIONS = [6, 8, 12, 16];
const STORAGE_OPTIONS = [64, 128, 256, 512];

export function FilterSidebar({
  brands,
  categories,
}: {
  brands: BrandDto[];
  categories: CategoryDto[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const get = (k: string) => params.get(k) ?? '';
  const paiseToRupees = (v: string) => (v ? String(Math.round(Number(v) / 100)) : '');

  const [minRs, setMinRs] = useState(paiseToRupees(get('minPrice')));
  const [maxRs, setMaxRs] = useState(paiseToRupees(get('maxPrice')));

  const push = (mutate: (sp: URLSearchParams) => void) => {
    const sp = new URLSearchParams(params.toString());
    mutate(sp);
    sp.delete('page');
    router.push(`${pathname}?${sp.toString()}`);
  };

  const setParam = (key: string, value: string) =>
    push((sp) => {
      if (value) sp.set(key, value);
      else sp.delete(key);
    });

  const applyPrice = () =>
    push((sp) => {
      if (minRs) sp.set('minPrice', String(Number(minRs) * 100));
      else sp.delete('minPrice');
      if (maxRs) sp.set('maxPrice', String(Number(maxRs) * 100));
      else sp.delete('maxPrice');
    });

  const clearAll = () => {
    setMinRs('');
    setMaxRs('');
    const q = get('q');
    router.push(q ? `${pathname}?q=${encodeURIComponent(q)}` : pathname);
  };

  const selectCls =
    'h-9 w-full rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer';
  const inputCls =
    'h-9 w-full rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';

  return (
    <aside className="space-y-5 lg:sticky lg:top-40">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Filters</h2>
        <button
          type="button"
          onClick={clearAll}
          className="cursor-pointer text-sm text-accent hover:underline"
        >
          Clear all
        </button>
      </div>

      <fieldset>
        <label className="mb-1 block text-sm font-medium">Brand</label>
        <select className={selectCls} value={get('brand')} onChange={(e) => setParam('brand', e.target.value)}>
          <option value="">All brands</option>
          {brands.map((b) => (
            <option key={b.id} value={b.slug}>
              {b.name}
            </option>
          ))}
        </select>
      </fieldset>

      <fieldset>
        <label className="mb-1 block text-sm font-medium">Category</label>
        <select className={selectCls} value={get('category')} onChange={(e) => setParam('category', e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </fieldset>

      <fieldset>
        <label className="mb-1 block text-sm font-medium">Condition</label>
        <select className={selectCls} value={get('condition')} onChange={(e) => setParam('condition', e.target.value)}>
          <option value="">New &amp; refurbished</option>
          <option value="new">New</option>
          <option value="refurbished">Refurbished</option>
        </select>
      </fieldset>

      <fieldset>
        <label className="mb-1 block text-sm font-medium">Price (₹)</label>
        <div className="flex items-center gap-2">
          <input
            className={inputCls}
            inputMode="numeric"
            placeholder="Min"
            value={minRs}
            onChange={(e) => setMinRs(e.target.value.replace(/\D/g, ''))}
          />
          <span className="text-muted-foreground">–</span>
          <input
            className={inputCls}
            inputMode="numeric"
            placeholder="Max"
            value={maxRs}
            onChange={(e) => setMaxRs(e.target.value.replace(/\D/g, ''))}
          />
        </div>
        <Button type="button" variant="outline" size="sm" className="mt-2 w-full" onClick={applyPrice}>
          Apply price
        </Button>
      </fieldset>

      <fieldset>
        <label className="mb-1 block text-sm font-medium">RAM</label>
        <select className={selectCls} value={get('ramGb')} onChange={(e) => setParam('ramGb', e.target.value)}>
          <option value="">Any</option>
          {RAM_OPTIONS.map((r) => (
            <option key={r} value={r}>
              {r} GB
            </option>
          ))}
        </select>
      </fieldset>

      <fieldset>
        <label className="mb-1 block text-sm font-medium">Storage</label>
        <select className={selectCls} value={get('storageGb')} onChange={(e) => setParam('storageGb', e.target.value)}>
          <option value="">Any</option>
          {STORAGE_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s} GB
            </option>
          ))}
        </select>
      </fieldset>

      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="h-4 w-4 cursor-pointer accent-[hsl(var(--primary))]"
          checked={get('is5g') === 'true'}
          onChange={(e) => setParam('is5g', e.target.checked ? 'true' : '')}
        />
        5G only
      </label>
    </aside>
  );
}
