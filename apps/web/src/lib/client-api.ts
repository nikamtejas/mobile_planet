import type {
  AddressDto,
  AddressInput,
  AuthTokens,
  BrandDto,
  BuybackAdminUpdate,
  BuybackAnswers,
  BuybackModelDto,
  BuybackPriceRuleDto,
  BuybackQuoteDto,
  BuybackRequestDto,
  BuybackRequestInput,
  BuybackVariantDto,
  CartDto,
  CreateOrderInput,
  OrderDto,
  ReviewDto,
  ReviewEligibilityDto,
  ReviewInput,
  ServiceabilityDto,
  StoreLocationDto,
  UserDto,
} from '@mobile-planet/types';

const BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000';
const CART_ID_KEY = 'mp_cart_id';
const TOKEN_KEY = 'mp_access';
const REFRESH_KEY = 'mp_refresh';

function getCartId(): string {
  let id = localStorage.getItem(CART_ID_KEY);
  if (!id) {
    id = crypto.randomUUID().replace(/-/g, '');
    localStorage.setItem(CART_ID_KEY, id);
  }
  return id;
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
export function setTokens(access: string, refresh: string): void {
  localStorage.setItem(TOKEN_KEY, access);
  localStorage.setItem(REFRESH_KEY, refresh);
}
export function clearTokens(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

async function req<T>(
  path: string,
  opts: { method?: string; body?: unknown; auth?: boolean } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-cart-id': getCartId(),
  };
  const token = getToken();
  if (token) headers.authorization = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, {
    method: opts.method ?? 'GET',
    headers,
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  });
  const text = await res.text();
  const json: unknown = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const message =
      (json as { error?: { message?: string } } | null)?.error?.message ?? 'Request failed';
    throw new Error(message);
  }
  return json as T;
}

export const cartApi = {
  get: () => req<CartDto>('/api/cart'),
  add: (sku: string, qty = 1) => req<CartDto>('/api/cart/items', { method: 'POST', body: { sku, qty } }),
  setQty: (sku: string, qty: number) =>
    req<CartDto>(`/api/cart/items/${encodeURIComponent(sku)}`, { method: 'PATCH', body: { qty } }),
  remove: (sku: string) =>
    req<CartDto>(`/api/cart/items/${encodeURIComponent(sku)}`, { method: 'DELETE' }),
  applyCoupon: (code: string) => req<CartDto>('/api/cart/coupon', { method: 'POST', body: { code } }),
  removeCoupon: () => req<CartDto>('/api/cart/coupon', { method: 'DELETE' }),
  merge: () => req<CartDto>('/api/cart/merge', { method: 'POST' }),
};

export const authApi = {
  requestOtp: (mobile: string) =>
    req<{ mobile: string; devCode?: string }>('/api/auth/otp/request', {
      method: 'POST',
      body: { mobile },
    }),
  verifyOtp: (mobile: string, code: string) =>
    req<AuthTokens>('/api/auth/otp/verify', { method: 'POST', body: { mobile, code } }),
  me: () => req<{ user: UserDto }>('/api/auth/me'),
};

export const addressApi = {
  list: () => req<{ data: AddressDto[] }>('/api/addresses'),
  create: (body: AddressInput) => req<{ data: AddressDto }>('/api/addresses', { method: 'POST', body }),
  remove: (id: string) => req<void>(`/api/addresses/${id}`, { method: 'DELETE' }),
};

export const orderApi = {
  create: (body: CreateOrderInput) => req<{ data: OrderDto }>('/api/orders', { method: 'POST', body }),
  get: (id: string) => req<{ data: OrderDto }>(`/api/orders/${id}`),
  list: () => req<{ data: OrderDto[] }>('/api/orders'),
};

export const serviceabilityApi = (pincode: string) =>
  req<{ data: ServiceabilityDto }>(`/api/serviceability/${pincode}`);

export const brandApi = {
  list: () => req<{ data: BrandDto[] }>('/api/brands'),
};

export const buybackApi = {
  models: (brand: string, q?: string) =>
    req<{ data: BuybackModelDto[] }>(
      `/api/buyback/models?brand=${encodeURIComponent(brand)}${q ? `&q=${encodeURIComponent(q)}` : ''}`,
    ),
  variants: (model: string) =>
    req<{ data: BuybackVariantDto[] }>(`/api/buyback/variants?model=${encodeURIComponent(model)}`),
  quote: (sku: string, answers: BuybackAnswers) =>
    req<{ data: BuybackQuoteDto }>('/api/buyback/quote', { method: 'POST', body: { sku, answers } }),
  create: (body: BuybackRequestInput) =>
    req<{ data: BuybackRequestDto }>('/api/buyback/requests', { method: 'POST', body }),
  list: () => req<{ data: BuybackRequestDto[] }>('/api/buyback/requests'),
  applicable: () => req<{ data: BuybackRequestDto[] }>('/api/buyback/requests/applicable'),
  respond: (id: string, accept: boolean) =>
    req<{ data: BuybackRequestDto }>(`/api/buyback/requests/${id}/respond`, {
      method: 'POST',
      body: { accept },
    }),
};

export const buybackAdminApi = {
  queue: (status?: string) =>
    req<{ data: BuybackRequestDto[] }>(
      `/api/admin/buyback/requests${status ? `?status=${status}` : ''}`,
    ),
  updateStatus: (id: string, body: BuybackAdminUpdate) =>
    req<{ data: BuybackRequestDto }>(`/api/admin/buyback/requests/${id}/status`, {
      method: 'PATCH',
      body,
    }),
  rules: () => req<{ data: BuybackPriceRuleDto[] }>('/api/admin/buyback/price-rules'),
  updateRule: (id: string, body: Record<string, unknown>) =>
    req<{ data: BuybackPriceRuleDto }>(`/api/admin/buyback/price-rules/${id}`, {
      method: 'PATCH',
      body,
    }),
  refurbish: (
    id: string,
    body: { grade: 'A' | 'B' | 'C'; warrantyDays: number; salePrice: number; stock: number },
  ) =>
    req<{ data: { productId: string; slug: string } }>(
      `/api/admin/buyback/requests/${id}/refurbish`,
      { method: 'POST', body },
    ),
};

export const reviewApi = {
  list: (slug: string) => req<{ data: ReviewDto[] }>(`/api/products/${slug}/reviews`),
  eligibility: (slug: string) =>
    req<{ data: ReviewEligibilityDto }>(`/api/products/${slug}/reviews/eligibility`),
  create: (slug: string, body: ReviewInput) =>
    req<{ data: ReviewDto }>(`/api/products/${slug}/reviews`, { method: 'POST', body }),
};

export const reviewsAdminApi = {
  queue: (status?: string) =>
    req<{ data: ReviewDto[] }>(`/api/admin/reviews${status ? `?status=${status}` : ''}`),
  moderate: (id: string, status: 'approved' | 'rejected') =>
    req<{ data: ReviewDto }>(`/api/admin/reviews/${id}`, { method: 'PATCH', body: { status } }),
};

export const storeApi = (q?: string) =>
  req<{ data: StoreLocationDto[] }>(`/api/stores${q ? `?q=${encodeURIComponent(q)}` : ''}`);

export const newsletterApi = (email: string) =>
  req<{ ok: boolean }>('/api/newsletter/subscribe', { method: 'POST', body: { email } });

export const apiBase = BASE;
