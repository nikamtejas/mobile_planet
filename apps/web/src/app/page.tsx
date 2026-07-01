import { Hero } from '@/components/sections/hero';
import { DealOfTheDay } from '@/components/sections/deal-of-the-day';
import { BrandRail } from '@/components/sections/brand-rail';
import { CollectionSection } from '@/components/sections/collection-section';
import type { Metadata } from 'next';
import type { CmsGroup } from '@mobile-planet/types';
import { fetchCmsSections } from '@/lib/api';
import { SHOP_BY_FEATURE, SHOP_BY_PRICE, SHOP_BY_USE, type Collection } from '@/lib/collections';

export const revalidate = 300;
export const metadata: Metadata = { alternates: { canonical: '/' } };

/** Prefer CMS-managed sections; fall back to the built-in curation if empty. */
async function collectionsFor(group: CmsGroup, fallback: Collection[]): Promise<Collection[]> {
  const sections = await fetchCmsSections(group);
  if (sections.length === 0) return fallback;
  return sections.map((s) => ({
    slug: s.id,
    title: s.title,
    query: s.query,
    ...(s.subtitle ? { subtitle: s.subtitle } : {}),
  }));
}

export default async function HomePage() {
  const [price, use, feature] = await Promise.all([
    collectionsFor('price', SHOP_BY_PRICE),
    collectionsFor('use', SHOP_BY_USE),
    collectionsFor('feature', SHOP_BY_FEATURE),
  ]);

  return (
    <main id="main" className="space-y-14 pb-16">
      <Hero />
      <DealOfTheDay />
      <BrandRail />
      <CollectionSection heading="Shop by price" collections={price} />
      <CollectionSection heading="Shop by use" collections={use} />
      <CollectionSection heading="Shop by feature" collections={feature} />
    </main>
  );
}
