import type { Metadata } from 'next';
import { Suspense } from 'react';
import { fetchBrands, fetchCategories, fetchProducts } from '@/lib/api';
import { ProductGrid } from '@/components/product/product-grid';
import { FilterSidebar } from '@/components/search/filter-sidebar';
import { SortSelect } from '@/components/listing/sort-select';
import { Pagination } from '@/components/listing/pagination';

// Search results are intentionally not indexed (thin/duplicate of catalog pages).
export const metadata: Metadata = {
  title: 'Search',
  robots: { index: false, follow: true },
};

const ALLOWED = [
  'q',
  'brand',
  'category',
  'condition',
  'minPrice',
  'maxPrice',
  'ramGb',
  'storageGb',
  'is5g',
  'sort',
  'page',
];

export default async function SearchPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await props.searchParams;
  const [brands, categories] = await Promise.all([fetchBrands(), fetchCategories()]);

  const usp = new URLSearchParams();
  for (const key of ALLOWED) {
    const v = sp[key];
    if (typeof v === 'string' && v !== '') usp.set(key, v);
  }
  usp.set('limit', '24');

  const { data, meta } = await fetchProducts(usp.toString());
  const q = typeof sp.q === 'string' ? sp.q : '';

  const hrefFor = (p: number) => {
    const c = new URLSearchParams(usp.toString());
    c.delete('limit');
    c.set('page', String(p));
    return `/search?${c.toString()}`;
  };

  return (
    <main id="main" className="container mx-auto px-4 py-8">
      <h1 className="mb-6 text-2xl font-extrabold">
        {q ? (
          <>
            Results for “{q}”{' '}
            <span className="text-base font-normal text-muted-foreground">({meta.total})</span>
          </>
        ) : (
          <>
            All phones{' '}
            <span className="text-base font-normal text-muted-foreground">({meta.total})</span>
          </>
        )}
      </h1>

      <div className="grid gap-8 lg:grid-cols-[240px_1fr]">
        <Suspense fallback={<div className="text-sm text-muted-foreground">Loading filters…</div>}>
          <FilterSidebar brands={brands} categories={categories} />
        </Suspense>

        <div>
          <div className="mb-4 flex items-center justify-end">
            <Suspense fallback={null}>
              <SortSelect />
            </Suspense>
          </div>
          <ProductGrid products={data} />
          <Pagination page={meta.page} totalPages={meta.totalPages} hrefFor={hrefFor} />
        </div>
      </div>
    </main>
  );
}
