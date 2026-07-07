/**
 * @mobile-planet/types — shared, runtime-validated contracts.
 *
 * Single source of truth for both /apps/web and /apps/api. Define a zod schema,
 * then `z.infer` the TypeScript type from it so validation and types never drift.
 */
import { z } from 'zod';

/* ------------------------------------------------------------------ */
/* Primitives                                                          */
/* ------------------------------------------------------------------ */

/** Money is stored in the smallest unit (paise) to avoid float drift. */
export const moneySchema = z.object({
  /** Amount in paise (e.g. ₹14,999.00 => 1499900). */
  amount: z.number().int().nonnegative(),
  currency: z.literal('INR').default('INR'),
});
export type Money = z.infer<typeof moneySchema>;

/* ------------------------------------------------------------------ */
/* Catalog                                                            */
/* ------------------------------------------------------------------ */

/** Catalog products are sold new or refurbished. (Buyback/exchange is a separate flow.) */
export const productConditionSchema = z.enum(['new', 'refurbished']);
export type ProductCondition = z.infer<typeof productConditionSchema>;

/** Refurbished grade; only meaningful when condition === 'refurbished'. */
export const refurbGradeSchema = z.enum(['A', 'B', 'C']);
export type RefurbGrade = z.infer<typeof refurbGradeSchema>;

export const slugSchema = z
  .string()
  .min(1)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'slug must be kebab-case');

export const productImageSchema = z.object({
  url: z.string().url(),
  alt: z.string().optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});
export type ProductImage = z.infer<typeof productImageSchema>;

export const refurbCheckItemSchema = z.object({
  label: z.string(),
  category: z.string().optional(),
  ok: z.boolean(),
});
export type RefurbCheckItem = z.infer<typeof refurbCheckItemSchema>;

export const refurbSchema = z.object({
  grade: refurbGradeSchema,
  warrantyDays: z.number().int().positive(),
  checkReport: z.string().optional(),
  /** Structured 40-point inspection report rendered on the PDP. */
  checklist: z.array(refurbCheckItemSchema).optional(),
});
export type Refurb = z.infer<typeof refurbSchema>;

/** Real-world phone specifications — the fields shoppers actually compare.
 *  All optional so partial data still renders; shared by the PDP specs table
 *  and the compare page (missing values show as "—"). */
export const productSpecsSchema = z.object({
  displaySizeInch: z.number().positive().optional(), // e.g. 6.7
  displayType: z.string().trim().optional(), // e.g. "AMOLED"
  refreshRateHz: z.number().int().positive().optional(), // e.g. 120
  resolution: z.string().trim().optional(), // e.g. "1080 × 2400"
  processor: z.string().trim().optional(), // e.g. "Snapdragon 8 Gen 3"
  rearCamera: z.string().trim().optional(), // e.g. "50MP + 12MP + 10MP"
  frontCamera: z.string().trim().optional(), // e.g. "32MP"
  batteryMah: z.number().int().positive().optional(), // e.g. 5000
  chargingW: z.number().int().positive().optional(), // e.g. 45
  os: z.string().trim().optional(), // e.g. "Android 15"
  weightG: z.number().positive().optional(), // e.g. 196
  sim: z.string().trim().optional(), // e.g. "Dual nano SIM"
  expandableStorage: z.boolean().optional(),
  nfc: z.boolean().optional(),
});
export type ProductSpecs = z.infer<typeof productSpecsSchema>;

/* ---- Response DTOs (text already resolved to the requested locale) ---- */

export const brandDtoSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  logoUrl: z.string().optional(),
  country: z.string().optional(),
});
export type BrandDto = z.infer<typeof brandDtoSchema>;

export const categoryDtoSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
});
export type CategoryDto = z.infer<typeof categoryDtoSchema>;

export const variantDtoSchema = z.object({
  id: z.string(),
  sku: z.string(),
  color: z.string(),
  ramGb: z.number().int().positive(),
  storageGb: z.number().int().positive(),
  /** Amounts in paise (₹14,999 => 1499900). */
  price: z.number().int().nonnegative(),
  mrp: z.number().int().nonnegative(),
  discountPct: z.number().int().nonnegative(),
  stock: z.number().int().nonnegative(),
  inStock: z.boolean(),
  images: z.array(productImageSchema),
});
export type VariantDto = z.infer<typeof variantDtoSchema>;

/** Compact product representation for list/grid + typeahead. */
export const productCardDtoSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  brand: z.string(),
  condition: productConditionSchema,
  refurbGrade: refurbGradeSchema.optional(),
  is5g: z.boolean(),
  price: z.number().int().nonnegative(),
  mrp: z.number().int().nonnegative(),
  discountPct: z.number().int().nonnegative(),
  inStock: z.boolean(),
  ratingAvg: z.number(),
  ratingCount: z.number().int().nonnegative(),
  thumbnail: z.string().optional(),
});
export type ProductCardDto = z.infer<typeof productCardDtoSchema>;

export const productDetailDtoSchema = productCardDtoSchema.extend({
  description: z.string(),
  tags: z.array(z.string()),
  brandRef: brandDtoSchema,
  category: categoryDtoSchema.optional(),
  refurb: refurbSchema.optional(),
  specs: productSpecsSchema.optional(),
  images: z.array(productImageSchema),
  variants: z.array(variantDtoSchema),
  ramOptions: z.array(z.number().int().positive()),
  storageOptions: z.array(z.number().int().positive()),
});
export type ProductDetailDto = z.infer<typeof productDetailDtoSchema>;

/* ------------------------------------------------------------------ */
/* API: pagination                                                    */
/* ------------------------------------------------------------------ */

/** Query params accepted by every list endpoint. Coerced from strings. */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

/** Coerce a query-string boolean ("true"/"1") without JS truthiness pitfalls. */
const queryBoolean = z
  .union([z.literal('true'), z.literal('false'), z.literal('1'), z.literal('0'), z.boolean()])
  .transform((v) => v === true || v === 'true' || v === '1');

export const productSortSchema = z.enum([
  'relevance',
  'price_asc',
  'price_desc',
  'newest',
  'rating',
  'discount',
]);
export type ProductSort = z.infer<typeof productSortSchema>;

export const productListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().min(1).optional(),
  brand: z.string().optional(), // brand slug
  category: z.string().optional(), // category slug
  condition: productConditionSchema.optional(),
  minPrice: z.coerce.number().int().nonnegative().optional(), // paise
  maxPrice: z.coerce.number().int().nonnegative().optional(),
  ramGb: z.coerce.number().int().positive().optional(),
  storageGb: z.coerce.number().int().positive().optional(),
  is5g: queryBoolean.optional(),
  sort: productSortSchema.optional(),
});
export type ProductListQuery = z.infer<typeof productListQuerySchema>;

export const typeaheadQuerySchema = z.object({
  q: z.string().trim().min(1),
  limit: z.coerce.number().int().positive().max(20).default(8),
});
export type TypeaheadQuery = z.infer<typeof typeaheadQuerySchema>;

/* ---- Admin write inputs ---- */

export const brandInputSchema = z.object({
  name: z.string().trim().min(1),
  slug: slugSchema,
  logoUrl: z.string().url().optional(),
  country: z.string().optional(),
});
export type BrandInput = z.infer<typeof brandInputSchema>;
export const brandUpdateSchema = brandInputSchema.partial();

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1),
  slug: slugSchema,
});
export type CategoryInput = z.infer<typeof categoryInputSchema>;
export const categoryUpdateSchema = categoryInputSchema.partial();

const productInputBase = z.object({
  title: z.string().trim().min(1),
  description: z.string().trim().min(1),
  slug: slugSchema,
  brandId: z.string().min(1),
  categoryId: z.string().min(1).optional(),
  condition: productConditionSchema,
  refurb: refurbSchema.optional(),
  specs: productSpecsSchema.optional(),
  tags: z.array(z.string()).default([]),
  is5g: z.boolean().default(false),
  images: z.array(productImageSchema).default([]),
  ratingAvg: z.number().min(0).max(5).optional(),
  ratingCount: z.number().int().nonnegative().optional(),
});
const refurbRequiredWhenRefurbished = (p: { condition: ProductCondition; refurb?: unknown }) =>
  p.condition !== 'refurbished' || p.refurb !== undefined;

export const productInputSchema = productInputBase.refine(refurbRequiredWhenRefurbished, {
  message: 'refurb details are required when condition is "refurbished"',
  path: ['refurb'],
});
export type ProductInput = z.infer<typeof productInputSchema>;
export const productUpdateSchema = productInputBase.partial();

const variantInputBase = z.object({
  sku: z.string().trim().min(1),
  color: z.string().trim().min(1),
  ramGb: z.number().int().positive(),
  storageGb: z.number().int().positive(),
  mrp: z.number().int().positive(),
  price: z.number().int().positive(),
  stock: z.number().int().nonnegative().default(0),
  images: z.array(productImageSchema).default([]),
});
export const variantInputSchema = variantInputBase.refine((v) => v.price <= v.mrp, {
  message: 'price must be <= mrp',
  path: ['price'],
});
export type VariantInput = z.infer<typeof variantInputSchema>;
export const variantUpdateSchema = variantInputBase.partial();

/** Spreadsheet cells: a blank cell means "not provided" (CSV and Excel both
 *  hand every column to every row, so optional columns arrive as ''). */
const blankToUndefined = (v: unknown): unknown =>
  typeof v === 'string' && v.trim() === '' ? undefined : v;
const blankable = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess(blankToUndefined, schema.optional());
/** Boolean cell tolerant of Excel's TRUE/FALSE capitalisation and blanks. */
const cellBoolean = z.preprocess(
  (v) => (typeof v === 'string' ? (v.trim() === '' ? undefined : v.trim().toLowerCase()) : v),
  queryBoolean.optional(),
);

/** One CSV/Excel row = one variant, keyed by product `slug` (rows sharing a
 *  slug group into one product). Spec columns land in the product's `specs`. */
export const productImportRowSchema = z
  .object({
    slug: slugSchema,
    title: z.string().trim().min(1),
    description: z.string().trim().min(1),
    brandSlug: z.string().trim().min(1),
    categorySlug: blankable(z.string().trim().min(1)),
    condition: productConditionSchema,
    refurbGrade: blankable(refurbGradeSchema),
    warrantyDays: blankable(z.coerce.number().int().positive()),
    checkReport: blankable(z.string().trim().min(1)), // refurb: inspection summary
    is5g: cellBoolean,
    tags: blankable(z.string()), // comma-separated
    // ---- Specifications (see productSpecsSchema) ----
    displaySizeInch: blankable(z.coerce.number().positive()),
    displayType: blankable(z.string().trim().min(1)),
    refreshRateHz: blankable(z.coerce.number().int().positive()),
    resolution: blankable(z.string().trim().min(1)),
    processor: blankable(z.string().trim().min(1)),
    rearCamera: blankable(z.string().trim().min(1)),
    frontCamera: blankable(z.string().trim().min(1)),
    batteryMah: blankable(z.coerce.number().int().positive()),
    chargingW: blankable(z.coerce.number().int().positive()),
    os: blankable(z.string().trim().min(1)),
    weightG: blankable(z.coerce.number().positive()),
    sim: blankable(z.string().trim().min(1)),
    expandableStorage: cellBoolean,
    nfc: cellBoolean,
    // ---- Variant ----
    color: z.string().trim().min(1),
    ramGb: z.coerce.number().int().positive(),
    storageGb: z.coerce.number().int().positive(),
    mrp: z.coerce.number().int().positive(),
    price: z.coerce.number().int().positive(),
    stock: z.coerce.number().int().nonnegative(),
    sku: z.string().trim().min(1),
  })
  .refine((r) => r.price <= r.mrp, { message: 'price must be <= mrp', path: ['price'] })
  .refine((r) => r.condition !== 'refurbished' || (r.refurbGrade && r.warrantyDays), {
    message: 'refurbGrade and warrantyDays are required when condition is "refurbished"',
    path: ['refurbGrade'],
  });
export type ProductImportRow = z.infer<typeof productImportRowSchema>;

export interface ImportError {
  row: number;
  message: string;
}
export interface ImportReport {
  importedProducts: number;
  importedVariants: number;
  failedRows: number;
  errors: ImportError[];
}

/** Generic paginated envelope returned by list endpoints. */
export const paginationMetaSchema = z.object({
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
  hasNext: z.boolean(),
  hasPrev: z.boolean(),
});
export type PaginationMeta = z.infer<typeof paginationMetaSchema>;

export interface Paginated<T> {
  data: T[];
  meta: PaginationMeta;
}

/** Uniform API error body. */
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

/* ------------------------------------------------------------------ */
/* Auth + RBAC                                                        */
/* ------------------------------------------------------------------ */

export const roleSchema = z.enum(['customer', 'catalog', 'ops', 'admin']);
export type Role = z.infer<typeof roleSchema>;
export const ROLES = roleSchema.options;

/** Any non-customer role can enter the admin console. */
export const STAFF_ROLES: Role[] = ['catalog', 'ops', 'admin'];
export const isStaff = (roles: readonly Role[]): boolean =>
  roles.some((r) => STAFF_ROLES.includes(r));

/** Indian mobile: 10 digits starting 6-9, optionally +91 / 91 prefixed. */
export const indianMobileSchema = z
  .string()
  .trim()
  .regex(/^(\+?91)?[6-9]\d{9}$/, 'Enter a valid Indian mobile number');

export const otpRequestSchema = z.object({ mobile: indianMobileSchema });
export type OtpRequest = z.infer<typeof otpRequestSchema>;

export const otpVerifySchema = z.object({
  mobile: indianMobileSchema,
  code: z.string().regex(/^\d{4,8}$/, 'OTP must be 4-8 digits'),
});
export type OtpVerify = z.infer<typeof otpVerifySchema>;

export const googleLoginSchema = z.object({ idToken: z.string().min(1) });
export type GoogleLogin = z.infer<typeof googleLoginSchema>;

export const refreshSchema = z.object({ refreshToken: z.string().min(1) });
export type RefreshRequest = z.infer<typeof refreshSchema>;

/* ----------------------------- Password auth ----------------------------- */

export const nameSchema = z.string().trim().min(2, 'Enter your name').max(80);
export const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email');

/** 8–72 chars (bcrypt caps at 72 bytes), with at least one letter and one number. */
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');

/** Sign up with name + email + Indian mobile + password. Both email and mobile
 * start unverified; the API sends a code to each channel to confirm ownership. */
export const registerSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  mobile: indianMobileSchema,
  password: passwordSchema,
});
export type RegisterInput = z.infer<typeof registerSchema>;

/** Log in with either the email or the mobile as the identifier + password. */
export const passwordLoginSchema = z.object({
  identifier: z.string().trim().min(1, 'Enter your email or mobile'),
  password: z.string().min(1, 'Enter your password'),
});
export type PasswordLogin = z.infer<typeof passwordLoginSchema>;

/** A 4–8 digit code used to verify an email address or mobile number. */
export const verifyCodeSchema = z.object({
  code: z.string().regex(/^\d{4,8}$/, 'Code must be 4-8 digits'),
});
export type VerifyCode = z.infer<typeof verifyCodeSchema>;

/** Staff creation via the setup secret key (admin bootstrap page). */
export const staffRoleSchema = z.enum(['admin', 'catalog', 'ops']);
export type StaffRole = z.infer<typeof staffRoleSchema>;

export const staffSignupSchema = z.object({
  secretKey: z.string().min(1, 'Enter the secret key'),
  name: nameSchema,
  email: emailSchema,
  mobile: indianMobileSchema,
  password: passwordSchema,
  role: staffRoleSchema,
});
export type StaffSignup = z.infer<typeof staffSignupSchema>;

/** Safe user representation returned to clients (never includes secrets). */
export const userDtoSchema = z.object({
  id: z.string(),
  name: z.string().optional(),
  email: z.string().optional(),
  mobile: z.string().optional(),
  roles: z.array(roleSchema),
  avatarUrl: z.string().optional(),
  emailVerified: z.boolean(),
  mobileVerified: z.boolean(),
});
export type UserDto = z.infer<typeof userDtoSchema>;

export const authTokensSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  user: userDtoSchema,
});
export type AuthTokens = z.infer<typeof authTokensSchema>;

/** Register response = tokens + (dev-only) the codes we "sent", so the console
 * stubs are testable without a live SMS/email gateway. */
export type AuthTokensWithDev = AuthTokens & {
  devEmailCode?: string;
  devMobileCode?: string;
};

/** Response of a "send a verification code" call (dev code surfaced by stubs). */
export interface SendCodeResult {
  devCode?: string;
}

/* ------------------------------------------------------------------ */
/* Cart                                                               */
/* ------------------------------------------------------------------ */

export const cartItemInputSchema = z.object({
  sku: z.string().trim().min(1),
  qty: z.number().int().positive().max(10),
});
export type CartItemInput = z.infer<typeof cartItemInputSchema>;

export const cartQtySchema = z.object({ qty: z.number().int().min(0).max(10) });
export type CartQty = z.infer<typeof cartQtySchema>;

export const cartMergeSchema = z.object({
  items: z.array(cartItemInputSchema).default([]),
});
export type CartMergeInput = z.infer<typeof cartMergeSchema>;

export interface CartLineDto {
  sku: string;
  productSlug: string;
  title: string;
  brand: string;
  color: string;
  ramGb: number;
  storageGb: number;
  unitPrice: number; // paise, GST-inclusive
  mrp: number;
  qty: number;
  lineTotal: number;
  image?: string;
  inStock: boolean;
  maxQty: number;
}

export interface OrderTotals {
  subtotal: number; // sum of line totals (GST-inclusive)
  discount: number;
  shipping: number;
  buybackAdjustment: number; // trade-in credit applied at checkout (paise)
  total: number; // payable
  taxableValue: number; // total ex-GST (on goods, before buyback credit)
  gst: number;
  cgst: number;
  sgst: number;
  igst: number;
  gstRate: number;
  couponCode?: string;
}

export interface CartDto {
  items: CartLineDto[];
  totals: OrderTotals;
  count: number;
}

/* ------------------------------------------------------------------ */
/* Address + serviceability                                           */
/* ------------------------------------------------------------------ */

export const pincodeSchema = z.string().regex(/^\d{6}$/, 'Enter a valid 6-digit pincode');

export const addressInputSchema = z.object({
  name: z.string().trim().min(1),
  phone: indianMobileSchema,
  line1: z.string().trim().min(1),
  line2: z.string().trim().optional(),
  city: z.string().trim().min(1),
  state: z.string().trim().min(1),
  pincode: pincodeSchema,
  isDefault: z.boolean().optional(),
});
export type AddressInput = z.infer<typeof addressInputSchema>;
export const addressUpdateSchema = addressInputSchema.partial();

export interface AddressDto {
  id: string;
  name: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
}

export interface ServiceabilityDto {
  pincode: string;
  serviceable: boolean;
  etaDays: number;
  cod: boolean;
}

/* ------------------------------------------------------------------ */
/* Coupons                                                            */
/* ------------------------------------------------------------------ */

export const couponTypeSchema = z.enum(['percent', 'flat']);
export type CouponType = z.infer<typeof couponTypeSchema>;

export const couponApplySchema = z.object({ code: z.string().trim().min(1) });
export type CouponApply = z.infer<typeof couponApplySchema>;

export const couponInputSchema = z.object({
  code: z.string().trim().min(1),
  type: couponTypeSchema,
  value: z.number().int().positive(), // percent (1-100) or flat paise
  minCartAmount: z.number().int().nonnegative().default(0),
  maxDiscount: z.number().int().positive().optional(),
  expiresAt: z.string().datetime().optional(),
  usageLimit: z.number().int().positive().optional(),
  perUserLimit: z.number().int().positive().optional(),
  active: z.boolean().default(true),
});
export type CouponInput = z.infer<typeof couponInputSchema>;

/* ------------------------------------------------------------------ */
/* Orders + checkout                                                  */
/* ------------------------------------------------------------------ */

export const paymentMethodSchema = z.enum(['cod', 'razorpay']);
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;

export const paymentStatusSchema = z.enum(['pending', 'paid', 'failed', 'refunded']);
export type PaymentStatus = z.infer<typeof paymentStatusSchema>;

export const orderStatusSchema = z.enum([
  'created',
  'confirmed',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
]);
export type OrderStatus = z.infer<typeof orderStatusSchema>;

/** Store pickup: which store to collect from and the appointment slot. */
export const orderPickupSchema = z.object({
  storeId: z.string().min(1),
  slot: z.string().trim().min(1, 'Pick an appointment slot'),
});
export type OrderPickupInput = z.infer<typeof orderPickupSchema>;

export const createOrderSchema = z
  .object({
    addressId: z.string().min(1).optional(),
    paymentMethod: paymentMethodSchema,
    couponCode: z.string().trim().optional(),
    buybackRequestId: z.string().optional(), // apply a trade-in credit
    pickup: orderPickupSchema.optional(), // in-store pickup instead of delivery
  })
  .refine((o) => Boolean(o.addressId) || Boolean(o.pickup), {
    message: 'Provide a delivery address or choose store pickup',
    path: ['addressId'],
  });
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export type OrderFulfilmentMode = 'delivery' | 'pickup';

export interface OrderFulfilmentDto {
  mode: OrderFulfilmentMode;
  storeId?: string;
  storeName?: string;
  slot?: string;
}

export interface OrderItemDto {
  sku: string;
  productSlug: string;
  title: string;
  brand: string;
  color: string;
  ramGb: number;
  storageGb: number;
  unitPrice: number;
  qty: number;
  lineTotal: number;
}

export interface OrderTimelineEntry {
  status: OrderStatus;
  at: string;
}

export interface RazorpayHandoff {
  keyId: string;
  orderId: string;
  amount: number; // paise
  currency: 'INR';
}

export interface OrderRefundDto {
  status: 'none' | 'partial' | 'full';
  amount: number; // paise
  reason?: string;
  refundedAt?: string;
}

/** How the money goes back: gateway reversal, a RazorpayX payout to the
 *  customer's UPI/bank account (COD), a manually-settled payout (COD without
 *  payout details), or a store-credit coupon (Return & Buy). */
export type RefundGateway = 'razorpay' | 'razorpayx' | 'manual' | 'store_credit';

/* ---- Refund payout destination (COD refunds) ---- */

/** Where a COD refund is paid out: a UPI ID or a bank account. */
export type RefundPayoutMode = 'upi' | 'bank';

/** Customer-provided payout destination. `accountNumber` is masked (last 4
 *  digits) in customer responses; admin/ops responses carry it in full so a
 *  payout can be made even when RazorpayX is not configured. */
export interface RefundDestinationDto {
  mode: RefundPayoutMode;
  upiId?: string;
  accountHolder?: string;
  accountNumber?: string;
  ifsc?: string;
  submittedAt: string;
}

export const refundDestinationInputSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('upi'),
    upiId: z
      .string()
      .trim()
      .regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{1,}@[a-zA-Z]{2,}$/, 'Enter a valid UPI ID (e.g. name@bank)'),
  }),
  z.object({
    mode: z.literal('bank'),
    accountHolder: z.string().trim().min(3, 'Enter the account holder name').max(100),
    accountNumber: z.string().trim().regex(/^\d{9,18}$/, 'Account number must be 9–18 digits'),
    ifsc: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter a valid IFSC code (e.g. HDFC0001234)'),
  }),
]);
export type RefundDestinationInput = z.infer<typeof refundDestinationInputSchema>;

/** Refund lifecycle (Amazon-style): initiated → processing → completed, with a
 *  failed branch. Manual payouts stay 'initiated' until ops confirms the
 *  transfer; Razorpay refunds are 'processing' until the gateway reports
 *  processed. */
export type RefundRecordStatus = 'initiated' | 'processing' | 'completed' | 'failed';

/** One tracked refund. Orders can accumulate several (partial refunds). */
export interface RefundRecordDto {
  refundId: string;
  gateway: RefundGateway;
  amount: number; // paise
  status: RefundRecordStatus;
  reason?: string;
  initiatedAt: string;
  /** When the customer should see the money (shown as "expected by"). */
  expectedBy?: string;
  completedAt?: string;
  failReason?: string;
}

export type ReturnType_ = 'refund' | 'exchange';
export type ReturnStatus = 'requested' | 'approved' | 'received' | 'rejected';
/** How the item comes back: courier pickup from the customer, or drop-off at a store. */
export type ReturnMethod = 'pickup' | 'dropoff';

/* ---- Return pickup: a courier agent collects the item from the customer ---- */

/** Which carrier runs the shipment. 'internal' = our own field team, driven
 *  manually by ops; 'bluedart' = Blue Dart / DHL eCommerce India via the
 *  Blue Dart API Suite; 'dhl' = DHL Express (adapter slot reserved). */
export const carrierCodeSchema = z.enum(['internal', 'bluedart', 'dhl']);
export type CarrierCode = z.infer<typeof carrierCodeSchema>;

/** Pickup milestones, Amazon-style: booked → agent on the job → en route
 *  (with a live location) → collected, with a failed-attempt branch. */
export const returnPickupStatusSchema = z.enum([
  'scheduled',
  'agent_assigned',
  'out_for_pickup',
  'picked_up',
  'failed',
]);
export type ReturnPickupStatus = z.infer<typeof returnPickupStatusSchema>;

export interface ReturnPickupEventDto {
  status: ReturnPickupStatus;
  at: string;
  location?: string;
  note?: string;
}

export interface ReturnPickupDto {
  carrier: CarrierCode;
  trackingId: string;
  status: ReturnPickupStatus;
  agentName?: string;
  agentPhone?: string;
  /** Last reported agent location ("near Andheri West"). */
  lastLocation?: string;
  /** When the customer should expect the agent. */
  expectedAt?: string;
  events: ReturnPickupEventDto[];
}

/** Ops updates to a scheduled pickup: milestone moves and/or agent details. */
export const returnPickupUpdateSchema = z.object({
  status: returnPickupStatusSchema.optional(),
  agentName: z.string().trim().min(1).max(80).optional(),
  agentPhone: indianMobileSchema.optional(),
  location: z.string().trim().min(1).max(120).optional(),
  expectedAt: z.string().datetime().optional(),
  note: z.string().trim().max(300).optional(),
});
export type ReturnPickupUpdate = z.infer<typeof returnPickupUpdateSchema>;

/* ---- Forward shipment: the order travelling to the customer ---- */

/** Delivery milestones, Amazon-style: booked with the carrier → picked up from
 *  the warehouse → moving between hubs → agent en route → handed over (OTP
 *  verified), with a failed-attempt branch that loops back to a re-attempt. */
export const shipmentStatusSchema = z.enum([
  'booked',
  'picked_up',
  'in_transit',
  'out_for_delivery',
  'delivered',
  'failed',
]);
export type ShipmentStatus = z.infer<typeof shipmentStatusSchema>;

export interface ShipmentEventDto {
  status: ShipmentStatus;
  at: string;
  location?: string;
  note?: string;
}

export interface ShipmentDto {
  carrier: CarrierCode;
  trackingId: string;
  status: ShipmentStatus;
  /** Delivery agent on the last mile. */
  agentName?: string;
  agentPhone?: string;
  /** Last reported location ("Bhiwandi sort centre"). */
  lastLocation?: string;
  /** Estimated delivery date shown as "Arriving by". */
  expectedAt?: string;
  deliveredAt?: string;
  /** Failed delivery attempts so far. */
  attempts: number;
  /** Handover code — present only in the customer's own view, never in
   *  admin responses (the agent must get it from the customer). */
  otp?: string;
  events: ShipmentEventDto[];
}

/** Ops/carrier-webhook updates to a booked shipment. Marking it delivered
 *  requires the customer's OTP. */
export const shipmentUpdateSchema = z.object({
  status: shipmentStatusSchema.optional(),
  agentName: z.string().trim().min(1).max(80).optional(),
  agentPhone: indianMobileSchema.optional(),
  location: z.string().trim().min(1).max(120).optional(),
  expectedAt: z.string().datetime().optional(),
  note: z.string().trim().max(300).optional(),
  otp: z.string().trim().regex(/^\d{4}$/, 'The delivery OTP is 4 digits').optional(),
});
export type ShipmentUpdate = z.infer<typeof shipmentUpdateSchema>;

/** A customer-initiated return: money back, or "Return & Buy" store credit.
 *  Flow: requested → approved (item travels back via pickup/drop-off) →
 *  received (inspection passed; refund/credit issued) — or rejected. */
export interface OrderReturnDto {
  type: ReturnType_;
  status: ReturnStatus;
  reason: string;
  method: ReturnMethod;
  /** Drop-off returns: which store and which appointment window. */
  storeId?: string;
  storeName?: string;
  dropSlot?: string;
  requestedAt: string;
  receivedAt?: string;
  resolvedAt?: string;
  /** Exchange returns: single-use store-credit coupon issued once received. */
  creditCouponCode?: string;
  /** Pickup returns: the reverse-pickup shipment, booked on approval. */
  pickup?: ReturnPickupDto;
}

export interface OrderDto {
  id: string;
  orderNo: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  items: OrderItemDto[];
  address: AddressDto;
  fulfilment?: OrderFulfilmentDto;
  totals: OrderTotals;
  timeline: OrderTimelineEntry[];
  invoiceUrl?: string;
  razorpay?: RazorpayHandoff;
  createdAt: string;
  /** Delivery promise made at checkout ("Arriving by …"), delivery mode only. */
  promisedAt?: string;
  /** Forward shipment — booked when the order ships. */
  shipment?: ShipmentDto;
  refund?: OrderRefundDto;
  /** Individual tracked refunds (the aggregate lives in `refund`). */
  refunds?: RefundRecordDto[];
  /** COD refunds: where the customer wants the money (UPI / bank account). */
  refundDestination?: RefundDestinationDto;
  returnRequest?: OrderReturnDto;
  /** Populated only on admin listings. */
  customer?: { id: string; name?: string; mobile?: string };
}

/* ------------------------------------------------------------------ */
/* Buyback (trade-in) engine                                          */
/* ------------------------------------------------------------------ */

export interface BuybackOption {
  value: string;
  label: string;
}
export interface BuybackQuestion {
  key: string;
  label: string;
  options: BuybackOption[];
}

/** Canonical condition questionnaire — shared by the UI and the quote engine. */
export const BUYBACK_QUESTIONS: BuybackQuestion[] = [
  {
    key: 'powersOn',
    label: 'Does the phone power on?',
    options: [
      { value: 'yes', label: 'Yes' },
      { value: 'no', label: 'No' },
    ],
  },
  {
    key: 'screen',
    label: 'Screen condition',
    options: [
      { value: 'flawless', label: 'Flawless' },
      { value: 'minor', label: 'Minor scratches' },
      { value: 'cracked', label: 'Cracked / broken' },
    ],
  },
  {
    key: 'touch',
    label: 'Is the touchscreen fully working?',
    options: [
      { value: 'yes', label: 'Yes' },
      { value: 'no', label: 'No' },
    ],
  },
  {
    key: 'battery',
    label: 'Battery health',
    options: [
      { value: 'gt85', label: 'Above 85%' },
      { value: '70to85', label: '70–85%' },
      { value: 'lt70', label: 'Below 70%' },
    ],
  },
  {
    key: 'accessories',
    label: 'Original charger included?',
    options: [
      { value: 'yes', label: 'Yes' },
      { value: 'no', label: 'No' },
    ],
  },
  {
    key: 'billbox',
    label: 'Bill & box',
    options: [
      { value: 'both', label: 'Both available' },
      { value: 'one', label: 'One of them' },
      { value: 'none', label: 'Neither' },
    ],
  },
  {
    key: 'faults',
    label: 'Any functional faults?',
    options: [
      { value: 'none', label: 'None' },
      { value: 'camera', label: 'Camera' },
      { value: 'speaker', label: 'Speaker / mic' },
      { value: 'multiple', label: 'Multiple issues' },
    ],
  },
];

export const buybackAnswersSchema = z.record(z.string(), z.string());
export type BuybackAnswers = z.infer<typeof buybackAnswersSchema>;

export const buybackQuoteInputSchema = z.object({
  sku: z.string().trim().min(1),
  answers: buybackAnswersSchema,
});
export type BuybackQuoteInput = z.infer<typeof buybackQuoteInputSchema>;

export const payoutModeSchema = z.enum(['cash', 'adjust']);
export type PayoutMode = z.infer<typeof payoutModeSchema>;

export const fulfilmentModeSchema = z.enum(['pickup', 'dropoff']);
export type FulfilmentMode = z.infer<typeof fulfilmentModeSchema>;

export const buybackRequestInputSchema = z.object({
  sku: z.string().trim().min(1),
  answers: buybackAnswersSchema,
  payout: z.object({ mode: payoutModeSchema }),
  fulfilment: z.object({
    mode: fulfilmentModeSchema,
    slot: z.string().min(1),
    addressId: z.string().optional(),
  }),
});
export type BuybackRequestInput = z.infer<typeof buybackRequestInputSchema>;

export const buybackStatusSchema = z.enum([
  'quoted',
  'scheduled',
  'inspected',
  'revised',
  'accepted',
  'rejected',
  'paid',
  'adjusted',
  'cancelled',
]);
export type BuybackStatus = z.infer<typeof buybackStatusSchema>;

/** Admin status transitions (revised needs a revised amount). */
export const buybackAdminUpdateSchema = z.object({
  status: buybackStatusSchema,
  revisedQuote: z.number().int().nonnegative().optional(),
  note: z.string().optional(),
});
export type BuybackAdminUpdate = z.infer<typeof buybackAdminUpdateSchema>;

export const buybackRespondSchema = z.object({ accept: z.boolean() });
export type BuybackRespond = z.infer<typeof buybackRespondSchema>;

export interface BuybackDeductionDto {
  label: string;
  amount: number; // paise
}
export interface BuybackQuoteDto {
  sku: string;
  brand: string;
  model: string;
  variant: string;
  base: number;
  deductions: BuybackDeductionDto[];
  finalQuote: number;
  expiresAt: string;
}
export interface BuybackRequestDto {
  id: string;
  device: { brand: string; model: string; variant: string; sku: string };
  answers: BuybackAnswers;
  quote: BuybackQuoteDto;
  revisedQuote?: { amount: number; note?: string; at: string };
  fulfilment: { mode: FulfilmentMode; slot: string; address?: AddressDto };
  payout: { mode: PayoutMode };
  status: BuybackStatus;
  appliedToOrderId?: string;
  timeline: { status: BuybackStatus; at: string; note?: string }[];
  createdAt: string;
}

/* device pickers */
export interface BuybackModelDto {
  productId: string;
  model: string;
  slug: string;
  brand: string;
}
export interface BuybackVariantDto {
  sku: string;
  variant: string;
  base: number;
}

/* admin price rules */
export const buybackDeductionRuleSchema = z
  .object({
    questionKey: z.string().min(1),
    optionValue: z.string().min(1),
    amount: z.number().int().nonnegative().optional(),
    percent: z.number().nonnegative().max(100).optional(),
  })
  .refine((r) => r.amount !== undefined || r.percent !== undefined, {
    message: 'Provide amount or percent',
  });
export type BuybackDeductionRule = z.infer<typeof buybackDeductionRuleSchema>;

export const buybackPriceRuleInputSchema = z.object({
  sku: z.string().trim().min(1),
  productId: z.string().min(1),
  brandId: z.string().min(1),
  model: z.string().min(1),
  variant: z.string().min(1),
  basePrice: z.number().int().nonnegative(),
  deductionRules: z.array(buybackDeductionRuleSchema).default([]),
  active: z.boolean().default(true),
});
export type BuybackPriceRuleInput = z.infer<typeof buybackPriceRuleInputSchema>;
export const buybackPriceRuleUpdateSchema = buybackPriceRuleInputSchema.partial();

export interface BuybackPriceRuleDto {
  id: string;
  sku: string;
  brand: string;
  model: string;
  variant: string;
  basePrice: number;
  deductionRules: BuybackDeductionRule[];
  active: boolean;
}

/* ------------------------------------------------------------------ */
/* Reviews & ratings                                                  */
/* ------------------------------------------------------------------ */

export const reviewStatusSchema = z.enum(['pending', 'approved', 'rejected']);
export type ReviewStatus = z.infer<typeof reviewStatusSchema>;

export const reviewInputSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional(),
  body: z.string().trim().min(3).max(2000),
});
export type ReviewInput = z.infer<typeof reviewInputSchema>;

export const reviewModerateSchema = z.object({ status: z.enum(['approved', 'rejected']) });
export type ReviewModerate = z.infer<typeof reviewModerateSchema>;

export interface ReviewDto {
  id: string;
  rating: number;
  title?: string;
  body: string;
  author: string; // display name (masked)
  status: ReviewStatus;
  productSlug?: string;
  createdAt: string;
}

export interface ReviewEligibilityDto {
  canReview: boolean;
  alreadyReviewed: boolean;
  reason?: string;
}

/* ------------------------------------------------------------------ */
/* Store locator                                                      */
/* ------------------------------------------------------------------ */

/** One weekday's opening window in 24h "HH:mm" store-local (IST) time;
 *  null = closed that day. */
export const dayHoursSchema = z
  .object({
    open: z.string().regex(/^\d{2}:\d{2}$/),
    close: z.string().regex(/^\d{2}:\d{2}$/),
  })
  .nullable();
export type DayHours = z.infer<typeof dayHoursSchema>;

/** Weekly opening hours, indexed Sunday (0) → Saturday (6), matching
 *  `Date#getDay()`. */
export const weeklyHoursSchema = z.array(dayHoursSchema).length(7);
export type WeeklyHours = z.infer<typeof weeklyHoursSchema>;

export interface StoreLocationDto {
  id: string;
  name: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  lat: number;
  lng: number;
  phone?: string;
  /** Legacy display string ("10am–9pm"); parsed into hours when
   *  `openingHours` is absent. */
  hours?: string;
  openingHours?: WeeklyHours;
}

/** Where the nearby-store search measured distances from. */
export interface StoreSearchOriginDto {
  lat: number;
  lng: number;
  /** How the origin was resolved: browser geolocation, the pincode geocoder,
   *  or a pincode-prefix approximation from known store locations. */
  source: 'location' | 'geocoded' | 'approximate';
}

/** Live, per-store search results: how far, whether it is open right now, and
 *  the appointment windows that fit its opening hours. */
export interface NearbyStoreInfoDto {
  /** Road-less straight-line distance; absent when no origin could be resolved. */
  distanceKm?: number;
  /** Within the suggested radius of the origin (see `radiusKm` on the options). */
  nearby?: boolean;
  openNow?: boolean;
  /** "Open now · closes 9:00 PM" / "Opens 10:00 AM" / "Closed today". */
  openLabel?: string;
  /** Appointment windows clipped to this store's opening hours. */
  slots?: string[];
}

/** Store-pickup finder: a store ranked by distance, with availability
 * for the requested SKUs. `unavailableSkus` lists what that store lacks. */
export interface PickupStoreDto extends NearbyStoreInfoDto {
  store: StoreLocationDto;
  available: boolean;
  unavailableSkus: string[];
}

export interface PickupOptionsDto {
  pincode: string;
  origin?: StoreSearchOriginDto;
  /** Stores flagged `nearby` sit within this many km of the origin. */
  radiusKm?: number;
  stores: PickupStoreDto[];
  /** Generic appointment windows — fallback when a store has no `slots`. */
  slots: string[];
}

/** Return drop-off: stores ranked by distance from the customer (no stock
 *  check — any store accepts returns). */
export interface DropoffStoreDto extends NearbyStoreInfoDto {
  store: StoreLocationDto;
}

export interface DropoffOptionsDto {
  origin?: StoreSearchOriginDto;
  radiusKm?: number;
  stores: DropoffStoreDto[];
  slots: string[];
}

/** Admin: per-store pickup inventory row. */
export interface StoreStockDto {
  sku: string;
  stock: number;
}

/** Admin: one SKU's shelf stock across every store (catalog's store-availability editor). */
export interface SkuStoreStockDto {
  store: StoreLocationDto;
  stock: number;
}

export const storeStockSetSchema = z.object({
  sku: z.string().trim().min(1),
  stock: z.number().int().min(0),
});
export type StoreStockSet = z.infer<typeof storeStockSetSchema>;

/** Admin: copy every pickup-stock row from another store into this one. */
export const cloneStoreStockSchema = z.object({ fromStoreId: z.string().trim().min(1) });
export type CloneStoreStockInput = z.infer<typeof cloneStoreStockSchema>;

/** Result of a stock clone: rows copied, and how many of them hold units. */
export interface CloneStockResultDto {
  copied: number;
  inStock: number;
}

/* ------------------------------------------------------------------ */
/* Newsletter                                                         */
/* ------------------------------------------------------------------ */

export const newsletterSchema = z.object({ email: z.string().email() });
export type NewsletterInput = z.infer<typeof newsletterSchema>;

/* ------------------------------------------------------------------ */
/* Refurbished intake (admin: accepted buyback -> refurb stock)       */
/* ------------------------------------------------------------------ */

export const refurbishIntakeSchema = z.object({
  grade: refurbGradeSchema,
  warrantyDays: z.number().int().positive().default(180),
  salePrice: z.number().int().positive(), // paise
  mrp: z.number().int().positive().optional(),
  stock: z.number().int().nonnegative().default(1),
});
export type RefurbishIntakeInput = z.infer<typeof refurbishIntakeSchema>;

/* ------------------------------------------------------------------ */
/* Admin console                                                      */
/* ------------------------------------------------------------------ */

/* ---- Coupons (admin) ---- */
export interface CouponDto {
  id: string;
  code: string;
  type: CouponType;
  value: number;
  minCartAmount: number;
  maxDiscount?: number;
  expiresAt?: string;
  usageLimit?: number;
  perUserLimit?: number;
  usedCount: number;
  active: boolean;
}
export const couponUpdateSchema = couponInputSchema.partial();

/* ---- Stores (admin CRUD) ---- */
export const storeInputSchema = z.object({
  name: z.string().trim().min(1),
  address: z.string().trim().min(1),
  city: z.string().trim().min(1),
  state: z.string().trim().min(1),
  pincode: pincodeSchema,
  lat: z.number(),
  lng: z.number(),
  phone: z.string().optional(),
  hours: z.string().optional(),
  openingHours: weeklyHoursSchema.optional(),
});
export type StoreInput = z.infer<typeof storeInputSchema>;
export const storeUpdateSchema = storeInputSchema.partial();

/* ---- CMS: banners + Shop-by-* sections ---- */
export const bannerInputSchema = z.object({
  title: z.string().trim().min(1),
  subtitle: z.string().trim().optional(),
  imageUrl: z.string().url().optional(),
  ctaText: z.string().trim().optional(),
  ctaHref: z.string().trim().optional(),
  order: z.number().int().default(0),
  active: z.boolean().default(true),
});
export type BannerInput = z.infer<typeof bannerInputSchema>;
export const bannerUpdateSchema = bannerInputSchema.partial();
export interface BannerDto {
  id: string;
  title: string;
  subtitle?: string;
  imageUrl?: string;
  ctaText?: string;
  ctaHref?: string;
  order: number;
  active: boolean;
}

export const cmsGroupSchema = z.enum(['price', 'use', 'feature']);
export type CmsGroup = z.infer<typeof cmsGroupSchema>;
export const cmsSectionInputSchema = z.object({
  group: cmsGroupSchema,
  title: z.string().trim().min(1),
  subtitle: z.string().trim().optional(),
  query: z.string().trim().min(1),
  order: z.number().int().default(0),
  active: z.boolean().default(true),
});
export type CmsSectionInput = z.infer<typeof cmsSectionInputSchema>;
export const cmsSectionUpdateSchema = cmsSectionInputSchema.partial();
export interface CmsSectionDto {
  id: string;
  group: CmsGroup;
  title: string;
  subtitle?: string;
  query: string;
  order: number;
  active: boolean;
}

/* ---- Orders (admin) ---- */
export const adminOrderQuerySchema = paginationQuerySchema.extend({
  status: orderStatusSchema.optional(),
  paymentStatus: paymentStatusSchema.optional(),
  method: paymentMethodSchema.optional(),
  q: z.string().trim().optional(),
});
export type AdminOrderQuery = z.infer<typeof adminOrderQuerySchema>;

export const orderStatusUpdateSchema = z.object({ status: orderStatusSchema });
export type OrderStatusUpdate = z.infer<typeof orderStatusUpdateSchema>;

export const refundInputSchema = z.object({
  amount: z.number().int().positive().optional(), // paise; default = full
  reason: z.string().trim().optional(),
});
export type RefundInput = z.infer<typeof refundInputSchema>;

/* ---- Returns ---- */
export const returnRequestInputSchema = z
  .object({
    type: z.enum(['refund', 'exchange']),
    reason: z.string().trim().min(5, 'Please describe the problem').max(500),
    method: z.enum(['pickup', 'dropoff']).default('pickup'),
    /** Drop-off returns: the chosen store and appointment slot. */
    storeId: z.string().min(1).optional(),
    slot: z.string().trim().min(1).optional(),
  })
  .refine((r) => r.method !== 'dropoff' || (r.storeId && r.slot), {
    message: 'Choose a store and a drop-off slot',
    path: ['storeId'],
  });
export type ReturnRequestInput = z.infer<typeof returnRequestInputSchema>;

export const returnDecisionSchema = z.object({
  action: z.enum(['approve', 'reject']),
  note: z.string().trim().max(500).optional(),
});
export type ReturnDecision = z.infer<typeof returnDecisionSchema>;

/* ---- Refund queue (admin/ops) ---- */

/** Where a refund case sits: pending return decisions, items travelling back,
 *  money in flight, and terminal states. */
export const refundStageSchema = z.enum([
  'requested',
  'awaiting_item',
  'processing',
  'completed',
  'failed',
]);
export type RefundStage = z.infer<typeof refundStageSchema>;

export const adminRefundQuerySchema = paginationQuerySchema.extend({
  stage: refundStageSchema.optional(),
  q: z.string().trim().optional(),
});
export type AdminRefundQuery = z.infer<typeof adminRefundQuerySchema>;

export interface RefundQueueSummaryDto {
  pendingReturns: number;
  awaitingItem: number;
  inProgress: { count: number; amount: number };
  completed: { count: number; amount: number };
}

export interface AdminRefundListDto {
  data: OrderDto[];
  meta: PaginationMeta;
  summary: RefundQueueSummaryDto;
}

/* ---- Store policy settings ---- */
export interface StoreSettingsDto {
  /** Days after delivery during which a return can be requested. */
  returnWindowDays: number;
}

export const storeSettingsInputSchema = z.object({
  returnWindowDays: z.number().int().min(1).max(60).optional(),
});
export type StoreSettingsInput = z.infer<typeof storeSettingsInputSchema>;

/* ---- Users / roles (admin) ---- */
export interface AdminUserDto {
  id: string;
  name?: string;
  mobile?: string;
  email?: string;
  roles: Role[];
}
export const setRolesSchema = z.object({ roles: z.array(roleSchema).min(1) });
export type SetRoles = z.infer<typeof setRolesSchema>;

/* ---- Audit log ---- */
export interface AuditLogDto {
  id: string;
  actor: string;
  action: string;
  target?: string;
  meta?: Record<string, unknown>;
  at: string;
}

/* ---- Dashboard ---- */
export interface DashboardDto {
  salesByDay: { date: string; orders: number; revenue: number }[];
  topProducts: { slug: string; title: string; qty: number; revenue: number }[];
  buyback: { total: number; byStatus: Record<string, number>; value: number };
  lowStock: { sku: string; title: string; stock: number }[];
  totals: { orders: number; revenue: number; pendingReviews: number };
}

/* ------------------------------------------------------------------ */
/* Support chat                                                       */
/* ------------------------------------------------------------------ */

export const supportMessageSchema = z.object({
  body: z.string().trim().min(1, 'Type a message').max(2000),
});
export type SupportMessageInput = z.infer<typeof supportMessageSchema>;

export type SupportSender = 'user' | 'staff';

export interface SupportMessageDto {
  id: string;
  sender: SupportSender;
  body: string;
  createdAt: string;
}

export interface SupportThreadDto {
  id: string;
  status: 'open' | 'closed';
  messages: SupportMessageDto[];
  createdAt: string;
  updatedAt: string;
}

/** Admin listing row: a thread + the customer + a preview of the last message. */
export interface SupportThreadSummaryDto {
  id: string;
  status: 'open' | 'closed';
  customer: { id: string; name?: string; mobile?: string; email?: string };
  lastMessage?: { sender: SupportSender; body: string; createdAt: string };
  messageCount: number;
  updatedAt: string;
}

export const supportStatusUpdateSchema = z.object({ status: z.enum(['open', 'closed']) });
export type SupportStatusUpdate = z.infer<typeof supportStatusUpdateSchema>;
