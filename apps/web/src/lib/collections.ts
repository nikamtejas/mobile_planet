/** Curated storefront collections — each is just a query against the catalog API. */
export interface Collection {
  slug: string;
  title: string;
  subtitle?: string;
  query: string;
}

export const SHOP_BY_PRICE: Collection[] = [
  { slug: 'budget', title: 'Under ₹15,000', query: 'category=budget&sort=price_asc' },
  { slug: 'mid-range', title: '₹15,000 – ₹30,000', query: 'category=mid-range&sort=price_asc' },
  { slug: 'premium', title: '₹30,000 – ₹60,000', query: 'category=premium&sort=price_asc' },
  { slug: 'flagship', title: 'Flagships ₹60,000+', query: 'category=flagship&sort=price_desc' },
];

export const SHOP_BY_USE: Collection[] = [
  { slug: 'gaming', title: 'Gaming', subtitle: '12GB+ RAM', query: 'ramGb=12&sort=rating' },
  { slug: 'camera', title: 'Camera & content', subtitle: 'Premium picks', query: 'category=premium&sort=rating' },
  { slug: 'everyday', title: 'Everyday value', subtitle: 'Best all-rounders', query: 'category=mid-range&sort=discount' },
  { slug: 'first-5g', title: 'First 5G phone', subtitle: 'Budget 5G', query: 'category=budget&is5g=true&sort=price_asc' },
];

export const SHOP_BY_FEATURE: Collection[] = [
  { slug: '5g', title: '5G ready', query: 'is5g=true&sort=price_asc' },
  { slug: 'refurbished', title: 'Certified refurbished', query: 'condition=refurbished&sort=discount' },
  { slug: 'deals', title: 'Biggest discounts', query: 'sort=discount' },
  { slug: 'top-rated', title: 'Top rated', query: 'sort=rating' },
];
