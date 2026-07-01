import type { MetadataRoute } from 'next';
import { fetchBrands, fetchCategories, fetchProducts } from '@/lib/api';
import { SITE } from '@/lib/site';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [brands, categories, products] = await Promise.all([
    fetchBrands(),
    fetchCategories(),
    fetchProducts('limit=100'),
  ]);
  const now = new Date();

  return [
    { url: SITE.url, lastModified: now, changeFrequency: 'daily', priority: 1 },
    ...categories.map((c) => ({
      url: `${SITE.url}/category/${c.slug}`,
      lastModified: now,
      changeFrequency: 'daily' as const,
      priority: 0.8,
    })),
    ...brands.map((b) => ({
      url: `${SITE.url}/brand/${b.slug}`,
      lastModified: now,
      changeFrequency: 'daily' as const,
      priority: 0.7,
    })),
    ...products.data.map((p) => ({
      url: `${SITE.url}/products/${p.slug}`,
      lastModified: now,
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    })),
  ];
}
