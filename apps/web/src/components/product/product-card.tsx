import Link from 'next/link';
import type { ProductCardDto } from '@mobile-planet/types';
import { ProductThumb } from './product-thumb';
import { ConditionBadge } from './condition-badge';
import { Price } from './price';
import { WishlistButton } from './wishlist-button';

export function ProductCard({ product }: { product: ProductCardDto }) {
  return (
    <div className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-ds-sm transition-shadow hover:shadow-ds-lg">
      <WishlistButton product={product} className="absolute right-2 top-2 z-10" />
      <Link href={`/products/${product.slug}`} className="flex flex-1 flex-col">
        <div className="relative aspect-square overflow-hidden">
          <ProductThumb title={product.title} imageUrl={product.thumbnail} className="h-full w-full" />
          {product.discountPct > 0 && (
            <span className="absolute left-2 top-2 rounded-md bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">
              {product.discountPct}% OFF
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-2 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">{product.brand}</span>
            <ConditionBadge condition={product.condition} grade={product.refurbGrade} />
          </div>
          {/* h2 keeps heading order valid wherever cards appear (after a page h1 or section h2). */}
          <h2 className="line-clamp-2 text-sm font-semibold leading-snug">{product.title}</h2>
          <div className="mt-auto pt-1">
            <Price
              price={product.price}
              mrp={product.mrp}
              discountPct={product.discountPct}
              size="sm"
            />
          </div>
          {!product.inStock && (
            <span className="text-xs font-medium text-destructive">Out of stock</span>
          )}
        </div>
      </Link>
    </div>
  );
}
