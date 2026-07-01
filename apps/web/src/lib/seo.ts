import type { ProductDetailDto } from '@mobile-planet/types';
import { SITE } from './site';
import { toRupees } from './format';

/** schema.org Product (+ Offer/AggregateOffer, AggregateRating when available). */
export function productJsonLd(p: ProductDetailDto): Record<string, unknown> {
  const url = `${SITE.url}/products/${p.slug}`;
  const availability = p.inStock
    ? 'https://schema.org/InStock'
    : 'https://schema.org/OutOfStock';
  const prices = p.variants.map((v) => toRupees(v.price));

  const offers =
    prices.length > 1
      ? {
          '@type': 'AggregateOffer',
          priceCurrency: 'INR',
          lowPrice: Math.min(...prices),
          highPrice: Math.max(...prices),
          offerCount: prices.length,
          availability,
          url,
        }
      : {
          '@type': 'Offer',
          priceCurrency: 'INR',
          price: toRupees(p.price),
          availability,
          url,
        };

  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.title,
    description: p.description,
    brand: { '@type': 'Brand', name: p.brand },
    ...(p.variants[0]?.sku ? { sku: p.variants[0].sku } : {}),
    ...(p.category ? { category: p.category.name } : {}),
    ...(p.images[0]?.url ? { image: p.images.map((i) => i.url) } : {}),
    offers,
    ...(p.ratingCount > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: p.ratingAvg,
            reviewCount: p.ratingCount,
          },
        }
      : {}),
  };
}

/** schema.org BreadcrumbList from ordered { name, url } crumbs. */
export function breadcrumbJsonLd(items: { name: string; url: string }[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      item: it.url,
    })),
  };
}
