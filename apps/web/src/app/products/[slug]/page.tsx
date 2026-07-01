import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { fetchProduct, fetchProducts, fetchReviews } from '@/lib/api';
import { Gallery } from '@/components/pdp/gallery';
import { VariantSelector } from '@/components/pdp/variant-selector';
import { EmiCalculator } from '@/components/pdp/emi-calculator';
import { PincodeCheck } from '@/components/pdp/pincode-check';
import { SpecsTable } from '@/components/pdp/specs-table';
import { RefurbReport } from '@/components/pdp/refurb-report';
import { ReviewsSection } from '@/components/pdp/reviews-section';
import { ConditionBadge } from '@/components/product/condition-badge';
import { JsonLd } from '@/components/seo/json-ld';
import { breadcrumbJsonLd, productJsonLd } from '@/lib/seo';
import { SITE } from '@/lib/site';

export const revalidate = 600;
export const dynamicParams = true;

export async function generateStaticParams() {
  const { data } = await fetchProducts('limit=50&sort=rating');
  return data.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata(props: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await props.params;
  const p = await fetchProduct(slug);
  if (!p) return { title: 'Product not found' };
  const image = p.images[0]?.url;
  return {
    title: p.title,
    description: p.description,
    alternates: { canonical: `/products/${slug}` },
    openGraph: {
      type: 'website',
      title: p.title,
      description: p.description,
      url: `${SITE.url}/products/${slug}`,
      ...(image ? { images: [image] } : {}),
    },
  };
}

export default async function ProductPage(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params;
  const p = await fetchProduct(slug);
  if (!p) notFound();
  const reviews = await fetchReviews(slug);

  const crumbs = [
    { name: 'Home', url: SITE.url },
    ...(p.category ? [{ name: p.category.name, url: `${SITE.url}/category/${p.category.slug}` }] : []),
    { name: p.title, url: `${SITE.url}/products/${slug}` },
  ];

  return (
    <main id="main" className="container mx-auto px-4 py-8">
      <JsonLd data={[productJsonLd(p), breadcrumbJsonLd(crumbs)]} />

      <nav className="mb-4 text-sm text-muted-foreground">
        <Link href="/" className="hover:text-foreground">
          Home
        </Link>{' '}
        /{' '}
        {p.category && (
          <>
            <Link href={`/category/${p.category.slug}`} className="capitalize hover:text-foreground">
              {p.category.name}
            </Link>{' '}
            /{' '}
          </>
        )}
        <span className="text-foreground">{p.title}</span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-2">
        <Gallery title={p.title} images={p.images} />
        <div className="space-y-5">
          <div className="flex items-center gap-3">
            <Link
              href={`/brand/${p.brandRef.slug}`}
              className="text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              {p.brand}
            </Link>
            <ConditionBadge condition={p.condition} grade={p.refurbGrade} />
          </div>
          <h1 className="text-2xl font-extrabold sm:text-3xl">{p.title}</h1>
          <VariantSelector product={p} />
          <PincodeCheck />
          <EmiCalculator price={p.price} />
        </div>
      </div>

      {p.refurb && (
        <section className="mt-12">
          <h2 className="mb-4 text-lg font-bold">Refurbished quality</h2>
          <RefurbReport refurb={p.refurb} />
        </section>
      )}

      <section className="mt-12 grid gap-8 lg:grid-cols-2">
        <div>
          <h2 className="mb-4 text-lg font-bold">Specifications</h2>
          <SpecsTable product={p} />
          <p className="mt-6 text-sm leading-relaxed text-muted-foreground">{p.description}</p>
        </div>
        <ReviewsSection
          slug={p.slug}
          initialReviews={reviews}
          ratingAvg={p.ratingAvg}
          ratingCount={p.ratingCount}
        />
      </section>
    </main>
  );
}
