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

export const refurbSchema = z.object({
  grade: refurbGradeSchema,
  warrantyDays: z.number().int().positive(),
  checkReport: z.string().optional(),
});
export type Refurb = z.infer<typeof refurbSchema>;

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

/** One CSV row = one variant, keyed by product `slug` (rows sharing a slug group into one product). */
export const productImportRowSchema = z
  .object({
    slug: slugSchema,
    title: z.string().trim().min(1),
    description: z.string().trim().min(1),
    brandSlug: z.string().trim().min(1),
    categorySlug: z.string().trim().optional(),
    condition: productConditionSchema,
    refurbGrade: refurbGradeSchema.optional(),
    warrantyDays: z.coerce.number().int().positive().optional(),
    is5g: queryBoolean.optional(),
    tags: z.string().optional(), // comma-separated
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

export const roleSchema = z.enum(['customer', 'staff', 'admin']);
export type Role = z.infer<typeof roleSchema>;
export const ROLES = roleSchema.options;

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
