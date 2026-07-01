import type { Metadata } from 'next';
import { fetchStores } from '@/lib/api';
import { StoreLocator } from '@/components/stores/store-locator';
import { SITE } from '@/lib/site';

export const revalidate = 3600;
export const metadata: Metadata = {
  title: 'Store locator',
  description: 'Find a Mobile Planet store near you — sales, service, trade-ins and pickups.',
  alternates: { canonical: '/stores' },
  openGraph: { title: 'Store locator', url: `${SITE.url}/stores` },
};

export default async function StoresPage() {
  const stores = await fetchStores();
  return (
    <main id="main" className="container mx-auto px-4 py-8">
      <h1 className="text-2xl font-extrabold">Find a store</h1>
      <p className="mt-1 text-muted-foreground">Sales, service, trade-ins and doorstep pickups.</p>
      <div className="mt-8">
        <StoreLocator initial={stores} />
      </div>
    </main>
  );
}
