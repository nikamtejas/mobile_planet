import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { fetchProducts } from '@/lib/api';
import { ProductRail } from '@/components/product/product-rail';
import type { Collection } from '@/lib/collections';

export async function CollectionSection({
  heading,
  collections,
}: {
  heading: string;
  collections: Collection[];
}) {
  const results = await Promise.all(collections.map((c) => fetchProducts(`${c.query}&limit=8`)));

  return (
    <section className="container mx-auto space-y-8 px-4">
      <h2 className="text-xl font-bold sm:text-2xl">{heading}</h2>
      {collections.map((c, i) => {
        const products = results[i]?.data ?? [];
        if (products.length === 0) return null;
        return (
          <div key={c.slug} className="space-y-3">
            <div className="flex items-end justify-between gap-2">
              <div>
                <h3 className="text-lg font-semibold">{c.title}</h3>
                {c.subtitle && <p className="text-sm text-muted-foreground">{c.subtitle}</p>}
              </div>
              <Link
                href={`/search?${c.query}`}
                className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-accent hover:underline"
              >
                View all
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
            <ProductRail products={products} />
          </div>
        );
      })}
    </section>
  );
}
