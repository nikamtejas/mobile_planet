import type {
  AddressDto,
  AddressInput,
  AdminRefundListDto,
  AdminUserDto,
  AuditLogDto,
  AuthTokens,
  AuthTokensWithDev,
  BannerDto,
  BannerInput,
  BrandDto,
  BrandInput,
  BuybackAdminUpdate,
  BuybackAnswers,
  BuybackModelDto,
  BuybackPriceRuleDto,
  BuybackQuoteDto,
  BuybackRequestDto,
  BuybackRequestInput,
  BuybackVariantDto,
  CartDto,
  CategoryDto,
  CategoryInput,
  CmsSectionDto,
  CmsSectionInput,
  CouponDto,
  CouponInput,
  CreateOrderInput,
  DashboardDto,
  DropoffOptionsDto,
  ImportReport,
  OrderDto,
  Paginated,
  PickupOptionsDto,
  ProductCardDto,
  ProductDetailDto,
  ProductInput,
  RefundDestinationInput,
  Role,
  ReviewDto,
  ReturnDecision,
  ReturnPickupUpdate,
  ReturnRequestInput,
  SkuStoreStockDto,
  ReviewEligibilityDto,
  ReviewInput,
  ServiceabilityDto,
  ShipmentUpdate,
  StaffSignup,
  StoreInput,
  StoreLocationDto,
  StoreSettingsDto,
  StoreSettingsInput,
  StoreStockDto,
  SupportThreadDto,
  SupportThreadSummaryDto,
  UserDto,
  VariantInput,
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
export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_KEY);
}
export function setTokens(access: string, refresh: string): void {
  localStorage.setItem(TOKEN_KEY, access);
  localStorage.setItem(REFRESH_KEY, refresh);
}
export function clearTokens(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

/** Fired when the session can no longer be renewed — the auth provider listens
 *  and clears the in-memory user so the UI actually logs out. */
export const SESSION_EXPIRED_EVENT = 'mp:session-expired';

/* ------------------------- Access-token refresh ------------------------- */

// Single-flight: many parallel 401s must trigger exactly one refresh call.
let refreshInFlight: Promise<boolean> | null = null;

async function doRefresh(): Promise<boolean> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return false;
  try {
    // Raw fetch (not req) — a 401 here must never recurse into another refresh.
    const res = await fetch(`${BASE}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return false;
    const json = (await res.json()) as AuthTokens;
    setTokens(json.accessToken, json.refreshToken);
    return true;
  } catch {
    return false;
  }
}

/** Rotate the token pair. On failure the session is over: clear tokens and
 *  broadcast so the UI logs out instead of showing stale data. */
async function refreshTokens(): Promise<boolean> {
  refreshInFlight ??= doRefresh().finally(() => {
    refreshInFlight = null;
  });
  const ok = await refreshInFlight;
  if (!ok) {
    clearTokens();
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  }
  return ok;
}

/** Build a human-readable error from an API error body, including zod field errors. */
function apiErrorMessage(json: unknown, fallback: string): string {
  const err = (json as { error?: { message?: string; details?: unknown } } | null)?.error;
  if (!err) return fallback;
  const details = err.details as { fieldErrors?: Record<string, string[]> } | undefined;
  const fieldErrors = details?.fieldErrors;
  if (fieldErrors) {
    const parts = Object.entries(fieldErrors)
      .filter(([, msgs]) => Array.isArray(msgs) && msgs.length > 0)
      .map(([field, msgs]) => `${field}: ${msgs[0]}`);
    if (parts.length > 0) return parts.join('; ');
  }
  return err.message ?? fallback;
}

async function req<T>(
  path: string,
  opts: { method?: string; body?: unknown; auth?: boolean; cache?: RequestCache } = {},
  isRetry = false,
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
    ...(opts.cache ? { cache: opts.cache } : {}),
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  });

  // Expired access token mid-session: rotate via the refresh token and retry
  // once. Credential endpoints are excluded — their 401 means "wrong password".
  if (res.status === 401 && token && !isRetry && !path.startsWith('/api/auth/')) {
    if (await refreshTokens()) return req<T>(path, opts, true);
  }

  const text = await res.text();
  const json: unknown = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new Error(apiErrorMessage(json, 'Request failed'));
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
  refresh: (refreshToken: string) =>
    req<AuthTokens>('/api/auth/refresh', { method: 'POST', body: { refreshToken } }),
  register: (body: { name: string; email: string; mobile: string; password: string }) =>
    req<AuthTokensWithDev>('/api/auth/register', { method: 'POST', body }),
  login: (identifier: string, password: string) =>
    req<AuthTokens>('/api/auth/login', { method: 'POST', body: { identifier, password } }),
  sendEmailCode: () => req<{ email: string; devCode?: string }>('/api/auth/email/send', { method: 'POST' }),
  verifyEmail: (code: string) =>
    req<{ user: UserDto }>('/api/auth/email/verify', { method: 'POST', body: { code } }),
  sendMobileCode: () => req<{ mobile: string; devCode?: string }>('/api/auth/mobile/send', { method: 'POST' }),
  verifyMobile: (code: string) =>
    req<{ user: UserDto }>('/api/auth/mobile/verify', { method: 'POST', body: { code } }),
  staffSignup: (body: StaffSignup) =>
    req<{ user: UserDto }>('/api/auth/staff-signup', { method: 'POST', body }),
  me: () => req<{ user: UserDto }>('/api/auth/me'),
};

export const addressApi = {
  list: () => req<{ data: AddressDto[] }>('/api/addresses'),
  create: (body: AddressInput) => req<{ data: AddressDto }>('/api/addresses', { method: 'POST', body }),
  update: (id: string, body: Partial<AddressInput>) =>
    req<{ data: AddressDto }>(`/api/addresses/${id}`, { method: 'PATCH', body }),
  remove: (id: string) => req<void>(`/api/addresses/${id}`, { method: 'DELETE' }),
};

export const supportApi = {
  thread: () => req<{ data: SupportThreadDto }>('/api/support'),
  send: (body: string) =>
    req<{ data: SupportThreadDto }>('/api/support/messages', { method: 'POST', body: { body } }),
};

export const supportAdminApi = {
  list: () => req<{ data: SupportThreadSummaryDto[] }>('/api/admin/support'),
  get: (id: string) => req<{ data: SupportThreadDto }>(`/api/admin/support/${id}`),
  reply: (id: string, body: string) =>
    req<{ data: SupportThreadDto }>(`/api/admin/support/${id}/reply`, { method: 'POST', body: { body } }),
  setStatus: (id: string, status: 'open' | 'closed') =>
    req<{ data: SupportThreadDto }>(`/api/admin/support/${id}`, { method: 'PATCH', body: { status } }),
};

export const orderApi = {
  create: (body: CreateOrderInput) => req<{ data: OrderDto }>('/api/orders', { method: 'POST', body }),
  get: (id: string) => req<{ data: OrderDto }>(`/api/orders/${id}`),
  list: () => req<{ data: OrderDto[] }>('/api/orders'),
  requestReturn: (id: string, body: ReturnRequestInput) =>
    req<{ data: OrderDto }>(`/api/orders/${id}/return`, { method: 'POST', body }),
  /** COD refunds: where the money should be paid out (UPI ID or bank account). */
  submitRefundDestination: (id: string, body: RefundDestinationInput) =>
    req<{ data: OrderDto }>(`/api/orders/${id}/refund-destination`, { method: 'POST', body }),
};

export const paymentApi = {
  /** Confirm a Razorpay checkout success server-side (signature-verified). */
  verifyRazorpay: (body: { razorpayOrderId: string; razorpayPaymentId: string; signature: string }) =>
    req<{ data: OrderDto }>('/api/payments/razorpay/verify', { method: 'POST', body }),
};

export const serviceabilityApi = (pincode: string) =>
  req<{ data: ServiceabilityDto }>(`/api/serviceability/${pincode}`);

export const brandApi = {
  list: () => req<{ data: BrandDto[] }>('/api/brands'),
};

export const categoryApi = {
  list: () => req<{ data: CategoryDto[] }>('/api/categories'),
};

/** Public product detail (used by compare to pull full specifications). */
export const productApi = {
  get: (slug: string) =>
    req<{ data: ProductDetailDto }>(`/api/products/${encodeURIComponent(slug)}`),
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

/** Search origin: a pincode, browser coordinates, or both. */
export type StoreSearchOrigin = { pincode?: string; lat?: number; lng?: number };

const originQuery = (o: StoreSearchOrigin): string => {
  const p = new URLSearchParams();
  if (o.pincode) p.set('pincode', o.pincode);
  if (o.lat !== undefined && o.lng !== undefined) {
    p.set('lat', String(o.lat));
    p.set('lng', String(o.lng));
  }
  return p.toString();
};

/** Store-pickup finder: stores ranked by distance from the pincode or live
 *  location, with availability for the SKUs and per-store hours/slots. */
export const pickupApi = (origin: StoreSearchOrigin, skus: string[]) =>
  req<{ data: PickupOptionsDto }>(
    `/api/stores/pickup?${originQuery(origin)}&skus=${encodeURIComponent(skus.join(','))}`,
  );

/** Return drop-off: stores ranked by distance (any store accepts returns). */
export const dropoffApi = (origin: StoreSearchOrigin = {}) =>
  req<{ data: DropoffOptionsDto }>(`/api/stores/dropoff-options?${originQuery(origin)}`);

export const newsletterApi = (email: string) =>
  req<{ ok: boolean }>('/api/newsletter/subscribe', { method: 'POST', body: { email } });

/** Public store policy (return window etc.). */
export const settingsApi = {
  get: () => req<{ data: StoreSettingsDto }>('/api/settings'),
};

/* ------------------------------------------------------------------ */
/* Admin console                                                      */
/* ------------------------------------------------------------------ */

/** Multipart upload (CSV import, media) — sends the auth header but lets the
 *  browser set the multipart boundary. */
async function reqForm<T>(path: string, form: FormData, isRetry = false): Promise<T> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, { method: 'POST', headers, body: form });
  if (res.status === 401 && token && !isRetry) {
    if (await refreshTokens()) return reqForm<T>(path, form, true);
  }
  const text = await res.text();
  const json: unknown = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new Error(apiErrorMessage(json, 'Upload failed'));
  }
  return json as T;
}

const qs = (params: Record<string, string | number | undefined>): string => {
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') usp.set(k, String(v));
  }
  const s = usp.toString();
  return s ? `?${s}` : '';
};

export const catalogAdminApi = {
  // Products + variants are read through the public catalog and mutated via admin routes.
  // The public routes are cached (Cache-Control: max-age=60) for storefront traffic, so
  // admin reads opt out with `no-store` — otherwise a save-then-reload can show a stale
  // browser-cached response (e.g. a just-added image missing from the reloaded list).
  listProducts: (query = '') =>
    req<Paginated<ProductCardDto>>(`/api/products${query ? `?${query}` : ''}`, { cache: 'no-store' }),
  getProduct: (slug: string) =>
    req<{ data: ProductDetailDto }>(`/api/products/${slug}`, { cache: 'no-store' }),
  createProduct: (body: Partial<ProductInput>) =>
    req<{ data: { id: string; slug: string } }>('/api/admin/catalog/products', {
      method: 'POST',
      body,
    }),
  updateProduct: (id: string, body: Partial<ProductInput>) =>
    req<{ data: unknown }>(`/api/admin/catalog/products/${id}`, { method: 'PATCH', body }),
  deleteProduct: (id: string) =>
    req<void>(`/api/admin/catalog/products/${id}`, { method: 'DELETE' }),
  createVariant: (productId: string, body: Partial<VariantInput>) =>
    req<{ data: unknown }>(`/api/admin/catalog/products/${productId}/variants`, {
      method: 'POST',
      body,
    }),
  updateVariant: (id: string, body: Partial<VariantInput>) =>
    req<{ data: unknown }>(`/api/admin/catalog/variants/${id}`, { method: 'PATCH', body }),
  deleteVariant: (id: string) =>
    req<void>(`/api/admin/catalog/variants/${id}`, { method: 'DELETE' }),
  listBrands: () => req<{ data: BrandDto[] }>('/api/admin/catalog/brands'),
  createBrand: (body: BrandInput) =>
    req<{ data: BrandDto }>('/api/admin/catalog/brands', { method: 'POST', body }),
  listCategories: () => req<{ data: CategoryDto[] }>('/api/admin/catalog/categories'),
  createCategory: (body: CategoryInput) =>
    req<{ data: CategoryDto }>('/api/admin/catalog/categories', { method: 'POST', body }),
  importCsv: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return reqForm<{ data: ImportReport }>('/api/admin/catalog/products/import', form);
  },
  upload: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return reqForm<{ data: { url: string; publicId: string; width?: number; height?: number } }>(
      '/api/admin/catalog/upload',
      form,
    );
  },
};

export const ordersAdminApi = {
  list: (params: { page?: number; status?: string; paymentStatus?: string; method?: string; q?: string } = {}) =>
    req<Paginated<OrderDto>>(`/api/admin/orders${qs(params)}`),
  get: (id: string) => req<{ data: OrderDto }>(`/api/admin/orders/${id}`),
  updateStatus: (id: string, status: string) =>
    req<{ data: OrderDto }>(`/api/admin/orders/${id}/status`, { method: 'PATCH', body: { status } }),
  markPaid: (id: string) =>
    req<{ data: OrderDto }>(`/api/admin/orders/${id}/mark-paid`, { method: 'POST' }),
  refund: (id: string, body: { amount?: number; reason?: string }) =>
    req<{ data: OrderDto }>(`/api/admin/orders/${id}/refund`, { method: 'POST', body }),
  decideReturn: (id: string, body: ReturnDecision) =>
    req<{ data: OrderDto }>(`/api/admin/orders/${id}/return`, { method: 'POST', body }),
  /** Returned item arrived + passed inspection → releases the refund/credit. */
  markReturnReceived: (id: string) =>
    req<{ data: OrderDto }>(`/api/admin/orders/${id}/return/received`, { method: 'POST' }),
  /** Move a booked return pickup through its milestones / update agent details. */
  updateReturnPickup: (id: string, body: ReturnPickupUpdate) =>
    req<{ data: OrderDto }>(`/api/admin/orders/${id}/return/pickup`, { method: 'PATCH', body }),
  /** Move the forward shipment through its milestones (delivered needs the customer's OTP). */
  updateShipment: (id: string, body: ShipmentUpdate) =>
    req<{ data: OrderDto }>(`/api/admin/orders/${id}/shipment`, { method: 'PATCH', body }),
  /** Pull live tracking from Blue Dart onto the shipment trail. */
  syncShipment: (id: string) =>
    req<{ data: OrderDto }>(`/api/admin/orders/${id}/shipment/sync`, { method: 'POST' }),
  /** Refunds/returns work queue with stage filter + summary tiles. */
  listRefunds: (params: { page?: number; stage?: string; q?: string } = {}) =>
    req<AdminRefundListDto>(`/api/admin/orders/refunds${qs(params)}`),
  /** Confirm a manually-settled (COD bank/UPI) payout went out. */
  completeRefund: (id: string, refundId: string) =>
    req<{ data: OrderDto }>(`/api/admin/orders/${id}/refunds/${encodeURIComponent(refundId)}/complete`, {
      method: 'POST',
    }),
  /** "Check refund status" against the Razorpay gateway. */
  syncRefund: (id: string, refundId: string) =>
    req<{ data: OrderDto }>(`/api/admin/orders/${id}/refunds/${encodeURIComponent(refundId)}/sync`, {
      method: 'POST',
    }),
  invoiceUrl: (id: string) => `${BASE}/api/admin/orders/${id}/invoice`,
};

export const couponsAdminApi = {
  list: () => req<{ data: CouponDto[] }>('/api/admin/coupons'),
  create: (body: CouponInput) =>
    req<{ data: CouponDto }>('/api/admin/coupons', { method: 'POST', body }),
  update: (id: string, body: Partial<CouponInput>) =>
    req<{ data: CouponDto }>(`/api/admin/coupons/${id}`, { method: 'PATCH', body }),
  remove: (id: string) => req<void>(`/api/admin/coupons/${id}`, { method: 'DELETE' }),
};

export const storesAdminApi = {
  list: (q?: string) =>
    req<{ data: StoreLocationDto[] }>(`/api/admin/stores${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  create: (body: StoreInput) =>
    req<{ data: StoreLocationDto }>('/api/admin/stores', { method: 'POST', body }),
  update: (id: string, body: Partial<StoreInput>) =>
    req<{ data: StoreLocationDto }>(`/api/admin/stores/${id}`, { method: 'PATCH', body }),
  remove: (id: string) => req<void>(`/api/admin/stores/${id}`, { method: 'DELETE' }),
  listStock: (id: string) => req<{ data: StoreStockDto[] }>(`/api/admin/stores/${id}/stock`),
  setStock: (id: string, sku: string, stock: number) =>
    req<{ data: StoreStockDto }>(`/api/admin/stores/${id}/stock`, {
      method: 'PUT',
      body: { sku, stock },
    }),
  /** Copy every stock row from another store into this one. */
  cloneStock: (id: string, fromStoreId: string) =>
    req<{ data: { copied: number; inStock: number } }>(`/api/admin/stores/${id}/stock/clone`, {
      method: 'POST',
      body: { fromStoreId },
    }),
  deleteStock: (id: string, sku: string) =>
    req<void>(`/api/admin/stores/${id}/stock/${encodeURIComponent(sku)}`, { method: 'DELETE' }),
  clearStock: (id: string) =>
    req<{ data: { deleted: number } }>(`/api/admin/stores/${id}/stock`, { method: 'DELETE' }),
  /** One SKU's shelf stock across every store (catalog availability editor). */
  stockBySku: (sku: string) =>
    req<{ data: SkuStoreStockDto[] }>(`/api/admin/stores/stock?sku=${encodeURIComponent(sku)}`),
};

export const cmsAdminApi = {
  listBanners: () => req<{ data: BannerDto[] }>('/api/admin/cms/banners'),
  createBanner: (body: BannerInput) =>
    req<{ data: BannerDto }>('/api/admin/cms/banners', { method: 'POST', body }),
  updateBanner: (id: string, body: Partial<BannerInput>) =>
    req<{ data: BannerDto }>(`/api/admin/cms/banners/${id}`, { method: 'PATCH', body }),
  removeBanner: (id: string) => req<void>(`/api/admin/cms/banners/${id}`, { method: 'DELETE' }),
  listSections: () => req<{ data: CmsSectionDto[] }>('/api/admin/cms/sections'),
  createSection: (body: CmsSectionInput) =>
    req<{ data: CmsSectionDto }>('/api/admin/cms/sections', { method: 'POST', body }),
  updateSection: (id: string, body: Partial<CmsSectionInput>) =>
    req<{ data: CmsSectionDto }>(`/api/admin/cms/sections/${id}`, { method: 'PATCH', body }),
  removeSection: (id: string) => req<void>(`/api/admin/cms/sections/${id}`, { method: 'DELETE' }),
};

export const dashboardApi = {
  get: () => req<{ data: DashboardDto }>('/api/admin/dashboard'),
};

export const settingsAdminApi = {
  get: () => req<{ data: StoreSettingsDto }>('/api/admin/settings'),
  update: (body: StoreSettingsInput) =>
    req<{ data: StoreSettingsDto }>('/api/admin/settings', { method: 'PATCH', body }),
};

export const auditApi = {
  list: (limit = 100) => req<{ data: AuditLogDto[] }>(`/api/admin/audit?limit=${limit}`),
};

export const usersAdminApi = {
  list: (q?: string) =>
    req<{ data: AdminUserDto[] }>(`/api/admin/users${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  setRoles: (id: string, roles: Role[]) =>
    req<{ data: AdminUserDto }>(`/api/admin/users/${id}/roles`, {
      method: 'PATCH',
      body: { roles },
    }),
};

export const apiBase = BASE;
