'use client';

import { useState } from 'react';
import { GitCompareArrows, Heart } from 'lucide-react';
import { useStore } from '@/providers/store';
import { Button } from '@/components/ui/button';
import { Price } from '@/components/product/price';
import { cn } from '@/lib/utils';
import type { ProductCardDto, ProductDetailDto } from '@mobile-planet/types';

function toCard(p: ProductDetailDto): ProductCardDto {
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    brand: p.brand,
    condition: p.condition,
    is5g: p.is5g,
    price: p.price,
    mrp: p.mrp,
    discountPct: p.discountPct,
    inStock: p.inStock,
    ratingAvg: p.ratingAvg,
    ratingCount: p.ratingCount,
    ...(p.refurbGrade ? { refurbGrade: p.refurbGrade } : {}),
    ...(p.thumbnail ? { thumbnail: p.thumbnail } : {}),
  };
}

export function VariantSelector({ product }: { product: ProductDetailDto }) {
  const variants = product.variants;
  const colors = [...new Set(variants.map((v) => v.color))];
  const storages = [...new Set(variants.map((v) => v.storageGb))].sort((a, b) => a - b);

  const [color, setColor] = useState(colors[0] ?? '');
  const [storage, setStorage] = useState(
    variants.find((v) => v.color === (colors[0] ?? ''))?.storageGb ?? storages[0] ?? 0,
  );

  const active =
    variants.find((v) => v.color === color && v.storageGb === storage) ??
    variants.find((v) => v.color === color) ??
    variants[0];

  const { isWishlisted, toggleWishlist, isCompared, toggleCompare, hydrated } = useStore();
  const card = toCard(product);
  const saved = hydrated && isWishlisted(product.slug);
  const compared = hydrated && isCompared(product.slug);

  const pickColor = (c: string) => {
    setColor(c);
    const s = variants.find((v) => v.color === c)?.storageGb;
    if (s !== undefined) setStorage(s);
  };

  return (
    <div className="space-y-5">
      {active ? (
        <div className="flex items-center gap-3">
          <Price price={active.price} mrp={active.mrp} discountPct={active.discountPct} size="lg" />
          <span
            className={cn(
              'text-sm font-medium',
              active.inStock ? 'text-primary' : 'text-destructive',
            )}
          >
            {active.inStock ? 'In stock' : 'Out of stock'}
          </span>
        </div>
      ) : (
        <Price price={product.price} mrp={product.mrp} discountPct={product.discountPct} size="lg" />
      )}
      <p className="text-xs text-muted-foreground">Inclusive of all taxes (GST)</p>

      {colors.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-medium">Colour: {color}</p>
          <div className="flex flex-wrap gap-2">
            {colors.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => pickColor(c)}
                className={cn(
                  'cursor-pointer rounded-md border px-3 py-1.5 text-sm transition-colors',
                  c === color ? 'border-primary bg-primary/10 font-semibold' : 'border-border hover:bg-muted',
                )}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      )}

      {storages.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-medium">Storage</p>
          <div className="flex flex-wrap gap-2">
            {storages.map((s) => {
              const available = variants.some((v) => v.color === color && v.storageGb === s);
              return (
                <button
                  key={s}
                  type="button"
                  disabled={!available}
                  onClick={() => setStorage(s)}
                  className={cn(
                    'cursor-pointer rounded-md border px-3 py-1.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                    s === storage && available
                      ? 'border-primary bg-primary/10 font-semibold'
                      : 'border-border hover:bg-muted',
                  )}
                >
                  {s} GB
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <Button
          type="button"
          variant="primary"
          className="flex-1"
          aria-pressed={saved}
          onClick={() => toggleWishlist(card)}
        >
          <Heart className={cn('h-4 w-4', saved && 'fill-current')} aria-hidden />
          {saved ? 'Saved to wishlist' : 'Save to wishlist'}
        </Button>
        <Button
          type="button"
          variant={compared ? 'secondary' : 'outline'}
          className="flex-1"
          aria-pressed={compared}
          onClick={() => toggleCompare(card)}
        >
          <GitCompareArrows className="h-4 w-4" aria-hidden />
          {compared ? 'Added to compare' : 'Compare'}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">Cart &amp; checkout arrive in a later milestone.</p>
    </div>
  );
}
