import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { fetchCategories, fetchProducts } from '@/lib/api';
import { ProductGrid } from '@/components/product/product-grid';
import { SortSelect } from '@/components/listing/sort-select';
import { Pagination } from '@/components/listing/pagination';
import { JsonLd } from '@/components/seo/json-ld';
import { breadcrumbJsonLd } from '@/lib/seo';
import { SITE } from '@/lib/site';

export const revalidate = 600;
export const dynamicParams = true;

export async function generateStaticParams() {
  const cats = await fetchCategories();
  return cats.map((c) => ({ slug: c.slug }));
}

async function getCategory(slug: string) {
  const cats = await fetchCategories();
  return cats.find((c) => c.slug === slug) ?? null;
}

export async function generateMetadata(props: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await props.params;
  const cat = await getCategory(slug);
  const name = cat?.name ?? slug;
  const title = `${name} phones`;
  const description = `Buy ${name} smartphones — new & certified refurbished, best prices, EMI & fast delivery across India.`;
  return {
    title,
    description,
    alternates: { canonical: `/category/${slug}` },
    openGraph: { title, description, url: `${SITE.url}/category/${slug}` },
  };
}

export default async function CategoryPage(props: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await props.params;
  const sp = await props.searchParams;
  const cat = await getCategory(slug);
  if (!cat) notFound();

  const sort = typeof sp.sort === 'string' ? sp.sort : 'newest';
  const page = typeof sp.page === 'string' ? Math.max(1, parseInt(sp.page, 10) || 1) : 1;
  const { data, meta } = await fetchProducts(`category=${slug}&sort=${sort}&page=${page}&limit=24`);

  return (
    <main id="main" className="container mx-auto px-4 py-8">
      <JsonLd
        data={breadcrumbJsonLd([
          { name: 'Home', url: SITE.url },
          { name: cat.name, url: `${SITE.url}/category/${slug}` },
        ])}
      />
      <nav className="mb-2 text-sm text-muted-foreground">
        <Link href="/" className="hover:text-foreground">
          Home
        </Link>{' '}
        / <span className="capitalize text-foreground">{cat.name}</span>
      </nav>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold capitalize">
          {cat.name} phones{' '}
          <span className="text-base font-normal text-muted-foreground">({meta.total})</span>
        </h1>
        <Suspense fallback={null}>
          <SortSelect />
        </Suspense>
      </div>
      <ProductGrid products={data} />
      <Pagination
        page={meta.page}
        totalPages={meta.totalPages}
        hrefFor={(p) => `/category/${slug}?sort=${sort}&page=${p}`}
      />
    </main>
  );
}
