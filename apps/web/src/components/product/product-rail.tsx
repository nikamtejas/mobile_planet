import type { ProductCardDto } from '@mobile-planet/types';
import { ProductCard } from './product-card';

/** Horizontal, scroll-snapping rail of product cards (used on the home page). */
export function ProductRail({ products }: { products: ProductCardDto[] }) {
  if (products.length === 0) return null;
  return (
    <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2">
      {products.map((p) => (
        <div key={p.id} className="w-44 shrink-0 snap-start sm:w-52">
          <ProductCard product={p} />
        </div>
      ))}
    </div>
  );
}
