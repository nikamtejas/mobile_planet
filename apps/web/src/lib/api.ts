import type {
  BannerDto,
  BrandDto,
  CategoryDto,
  CmsGroup,
  CmsSectionDto,
  Paginated,
  ProductCardDto,
  ProductDetailDto,
  ReviewDto,
  StoreLocationDto,
} from '@mobile-planet/types';

const BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000';

/** Resilient JSON GET — returns null on any failure so builds/SSR never hard-crash. */
async function getJson<T>(path: string, revalidate: number): Promise<T | null> {
  try {
    const res = await fetch(`${BASE}${path}`, { next: { revalidate } });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

const EMPTY_META = {
  page: 1,
  limit: 20,
  total: 0,
  totalPages: 0,
  hasNext: false,
  hasPrev: false,
};

export async function fetchProducts(
  query = '',
  revalidate = 300,
): Promise<Paginated<ProductCardDto>> {
  const qs = query ? `?${query}` : '';
  const json = await getJson<Paginated<ProductCardDto>>(`/api/products${qs}`, revalidate);
  return json ?? { data: [], meta: { ...EMPTY_META } };
}

export async function fetchProduct(
  slug: string,
  revalidate = 300,
): Promise<ProductDetailDto | null> {
  const json = await getJson<{ data: ProductDetailDto }>(
    `/api/products/${encodeURIComponent(slug)}`,
    revalidate,
  );
  return json?.data ?? null;
}

export async function fetchReviews(slug: string, revalidate = 120): Promise<ReviewDto[]> {
  const json = await getJson<{ data: ReviewDto[] }>(
    `/api/products/${encodeURIComponent(slug)}/reviews`,
    revalidate,
  );
  return json?.data ?? [];
}

export async function fetchStores(revalidate = 3600): Promise<StoreLocationDto[]> {
  const json = await getJson<{ data: StoreLocationDto[] }>('/api/stores', revalidate);
  return json?.data ?? [];
}

/**
 * An empty taxonomy list almost always means the response was cached while the
 * API was down or the DB unseeded (an online store always has brands/categories).
 * Retry once bypassing the data cache so the site self-heals on the next request
 * instead of serving an empty nav for the whole revalidate window.
 */
async function getListWithEmptyRetry<T>(path: string, revalidate: number): Promise<T[]> {
  const json = await getJson<{ data: T[] }>(path, revalidate);
  if (json?.data?.length) return json.data;
  try {
    const res = await fetch(`${BASE}${path}`, { cache: 'no-store' });
    if (!res.ok) return [];
    return ((await res.json()) as { data: T[] }).data ?? [];
  } catch {
    return [];
  }
}

export async function fetchBrands(revalidate = 3600): Promise<BrandDto[]> {
  return getListWithEmptyRetry<BrandDto>('/api/brands', revalidate);
}

export async function fetchCategories(revalidate = 3600): Promise<CategoryDto[]> {
  return getListWithEmptyRetry<CategoryDto>('/api/categories', revalidate);
}

export async function fetchBanners(revalidate = 300): Promise<BannerDto[]> {
  const json = await getJson<{ data: BannerDto[] }>('/api/cms/banners', revalidate);
  return json?.data ?? [];
}

export async function fetchCmsSections(group: CmsGroup, revalidate = 300): Promise<CmsSectionDto[]> {
  const json = await getJson<{ data: CmsSectionDto[] }>(`/api/cms/sections?group=${group}`, revalidate);
  return json?.data ?? [];
}

/** Client-side typeahead (used by the header search box). */
export async function fetchTypeahead(q: string, signal?: AbortSignal): Promise<ProductCardDto[]> {
  try {
    const res = await fetch(
      `${BASE}/api/search/typeahead?q=${encodeURIComponent(q)}`,
      signal ? { signal } : undefined,
    );
    if (!res.ok) return [];
    const json = (await res.json()) as { data: ProductCardDto[] };
    return json.data ?? [];
  } catch {
    return [];
  }
}
