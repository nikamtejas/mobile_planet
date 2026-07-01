import Link from 'next/link';
import { fetchBrands } from '@/lib/api';

export async function BrandRail() {
  const brands = await fetchBrands();
  if (brands.length === 0) return null;
  return (
    <section className="container mx-auto px-4">
      <h2 className="mb-4 text-xl font-bold sm:text-2xl">Shop by brand</h2>
      <div className="flex flex-wrap gap-3">
        {brands.map((b) => (
          <Link
            key={b.id}
            href={`/brand/${b.slug}`}
            className="flex h-16 min-w-28 flex-1 items-center justify-center rounded-xl border border-border bg-card px-4 font-semibold shadow-ds-sm transition-shadow hover:shadow-ds-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {b.name}
          </Link>
        ))}
      </div>
    </section>
  );
}
