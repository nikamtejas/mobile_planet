import Link from 'next/link';
import { fetchProducts } from '@/lib/api';
import { ProductThumb } from '@/components/product/product-thumb';
import { Price } from '@/components/product/price';
import { ConditionBadge } from '@/components/product/condition-badge';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export async function DealOfTheDay() {
  let { data } = await fetchProducts('sort=discount&limit=1');
  // An empty result usually means the cache captured a response while the API
  // was down — retry uncached so the deal reappears without waiting out the
  // revalidate window.
  if (!data[0]) ({ data } = await fetchProducts('sort=discount&limit=1', 0));
  const p = data[0];
  if (!p) return null;
  return (
    <section className="container mx-auto px-4">
      <div className="grid overflow-hidden rounded-2xl border border-border bg-card shadow-ds-md md:grid-cols-2">
        <div className="relative aspect-square md:aspect-auto md:min-h-72">
          <ProductThumb title={p.title} imageUrl={p.thumbnail} className="h-full w-full" sizes="(max-width: 768px) 100vw, 50vw" />
        </div>
        <div className="flex flex-col justify-center gap-4 p-6 md:p-10">
          <span className="inline-flex w-fit items-center rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground">
            Deal of the day · {p.discountPct}% OFF
          </span>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">{p.brand}</span>
            <ConditionBadge condition={p.condition} grade={p.refurbGrade} />
          </div>
          <h2 className="text-2xl font-extrabold sm:text-3xl">{p.title}</h2>
          <Price price={p.price} mrp={p.mrp} discountPct={p.discountPct} size="lg" />
          <Link href={`/products/${p.slug}`} className={cn(buttonVariants({ variant: 'primary' }), 'w-fit')}>
            View deal
          </Link>
        </div>
      </div>
    </section>
  );
}
