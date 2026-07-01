import { Hero } from '@/components/sections/hero';
import { DealOfTheDay } from '@/components/sections/deal-of-the-day';
import { BrandRail } from '@/components/sections/brand-rail';
import { CollectionSection } from '@/components/sections/collection-section';
import type { Metadata } from 'next';
import { SHOP_BY_FEATURE, SHOP_BY_PRICE, SHOP_BY_USE } from '@/lib/collections';

export const revalidate = 300;
export const metadata: Metadata = { alternates: { canonical: '/' } };

export default function HomePage() {
  return (
    <main id="main" className="space-y-14 pb-16">
      <Hero />
      <DealOfTheDay />
      <BrandRail />
      <CollectionSection heading="Shop by price" collections={SHOP_BY_PRICE} />
      <CollectionSection heading="Shop by use" collections={SHOP_BY_USE} />
      <CollectionSection heading="Shop by feature" collections={SHOP_BY_FEATURE} />
    </main>
  );
}
