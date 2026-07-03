'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { productApi } from '@/lib/client-api';
import { useStore } from '@/providers/store';
import { ProductThumb } from '@/components/product/product-thumb';
import { buttonVariants } from '@/components/ui/button';
import { formatInr } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ProductCardDto, ProductDetailDto, ProductSpecs } from '@mobile-planet/types';

const ATTRIBUTES: { label: string; value: (p: ProductCardDto) => string }[] = [
  { label: 'Brand', value: (p) => p.brand },
  {
    label: 'Condition',
    value: (p) =>
      p.condition === 'refurbished'
        ? `Refurbished${p.refurbGrade ? ` · ${p.refurbGrade}` : ''}`
        : 'New',
  },
  { label: 'Network', value: (p) => (p.is5g ? '5G' : '4G') },
  { label: 'Price', value: (p) => formatInr(p.price) },
  { label: 'MRP', value: (p) => formatInr(p.mrp) },
  { label: 'Discount', value: (p) => (p.discountPct > 0 ? `${p.discountPct}% off` : '—') },
  {
    label: 'Rating',
    value: (p) => (p.ratingCount > 0 ? `${p.ratingAvg.toFixed(1)} (${p.ratingCount})` : '—'),
  },
  { label: 'Availability', value: (p) => (p.inStock ? 'In stock' : 'Out of stock') },
];

/** Real-world spec rows, answered from each phone's full product detail. */
const SPEC_ROWS: { label: string; value: (s: ProductSpecs) => string | undefined }[] = [
  {
    label: 'Display',
    value: (s) =>
      [
        s.displaySizeInch ? `${s.displaySizeInch}″` : '',
        s.displayType ?? '',
        s.refreshRateHz ? `${s.refreshRateHz} Hz` : '',
      ]
        .filter(Boolean)
        .join(' · ') || undefined,
  },
  { label: 'Resolution', value: (s) => s.resolution },
  { label: 'Processor', value: (s) => s.processor },
  { label: 'Rear camera', value: (s) => s.rearCamera },
  { label: 'Front camera', value: (s) => s.frontCamera },
  { label: 'Battery', value: (s) => (s.batteryMah ? `${s.batteryMah} mAh` : undefined) },
  { label: 'Charging', value: (s) => (s.chargingW ? `${s.chargingW}W` : undefined) },
  { label: 'OS', value: (s) => s.os },
  { label: 'Weight', value: (s) => (s.weightG ? `${s.weightG} g` : undefined) },
  { label: 'SIM', value: (s) => s.sim },
  {
    label: 'Expandable storage',
    value: (s) =>
      s.expandableStorage === undefined ? undefined : s.expandableStorage ? 'Yes' : 'No',
  },
  { label: 'NFC', value: (s) => (s.nfc === undefined ? undefined : s.nfc ? 'Yes' : 'No') },
];

export function CompareView() {
  const { compare, removeCompare, hydrated } = useStore();
  // Compared cards are lightweight snapshots; fetch full details for specs.
  const [details, setDetails] = useState<Record<string, ProductDetailDto | null>>({});

  useEffect(() => {
    for (const p of compare) {
      if (details[p.slug] !== undefined) continue;
      setDetails((d) => ({ ...d, [p.slug]: null })); // mark as loading
      void productApi
        .get(p.slug)
        .then((r) => setDetails((d) => ({ ...d, [p.slug]: r.data })))
        .catch(() => {});
    }
  }, [compare, details]);

  // Only show spec rows that at least one compared phone can answer.
  const specRows = SPEC_ROWS.filter((row) =>
    compare.some((p) => {
      const s = details[p.slug]?.specs;
      return s ? row.value(s) !== undefined : false;
    }),
  );

  return (
    <main id="main" className="container mx-auto px-4 py-8">
      <h1 className="mb-6 text-2xl font-extrabold">Compare phones</h1>

      {!hydrated ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : compare.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-20 text-center">
          <p className="text-muted-foreground">Add phones to compare from any product.</p>
          <Link href="/search" className={cn(buttonVariants({ variant: 'primary' }))}>
            Browse phones
          </Link>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-sm">
            <thead>
              <tr>
                <th className="w-32" />
                {compare.map((p) => (
                  <th key={p.slug} className="p-3 align-top">
                    <div className="relative mx-auto aspect-square w-24 overflow-hidden rounded-lg border border-border">
                      <ProductThumb title={p.title} imageUrl={p.thumbnail} className="h-full w-full" sizes="96px" />
                    </div>
                    <Link
                      href={`/products/${p.slug}`}
                      className="mt-2 block text-center font-semibold hover:text-accent"
                    >
                      {p.title}
                    </Link>
                    <button
                      type="button"
                      onClick={() => removeCompare(p.slug)}
                      className="mx-auto mt-1 flex cursor-pointer items-center gap-1 text-xs text-muted-foreground hover:text-destructive"
                    >
                      <X className="h-3 w-3" aria-hidden />
                      Remove
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ATTRIBUTES.map((attr) => (
                <tr key={attr.label} className="border-t border-border">
                  <th scope="row" className="p-3 text-left font-medium text-muted-foreground">
                    {attr.label}
                  </th>
                  {compare.map((p) => (
                    <td key={p.slug} className="p-3 text-center tabular-nums">
                      {attr.value(p)}
                    </td>
                  ))}
                </tr>
              ))}
              {specRows.map((row) => (
                <tr key={row.label} className="border-t border-border">
                  <th scope="row" className="p-3 text-left font-medium text-muted-foreground">
                    {row.label}
                  </th>
                  {compare.map((p) => {
                    const s = details[p.slug]?.specs;
                    return (
                      <td key={p.slug} className="p-3 text-center tabular-nums">
                        {(s && row.value(s)) ?? '—'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
