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

/** Supported UI locales. Marathi (`mr`) renders in Devanagari. */
export const localeSchema = z.enum(['en', 'mr']);
export type Locale = z.infer<typeof localeSchema>;

export const LOCALES = localeSchema.options;
export const DEFAULT_LOCALE: Locale = 'en';

/** Bilingual string. `en` required; `mr` optional (falls back to `en`). */
export const localizedStringSchema = z.object({
  en: z.string().min(1),
  mr: z.string().min(1).optional(),
});
export type LocalizedString = z.infer<typeof localizedStringSchema>;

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

/** A phone can be sold new, refurbished, or accepted via buyback/exchange. */
export const productConditionSchema = z.enum(['new', 'refurbished', 'buyback']);
export type ProductCondition = z.infer<typeof productConditionSchema>;

/** Refurbished grade; only meaningful when condition === 'refurbished'. */
export const refurbGradeSchema = z.enum(['A', 'B', 'C']);
export type RefurbGrade = z.infer<typeof refurbGradeSchema>;

export const productImageSchema = z.object({
  url: z.string().url(),
  alt: localizedStringSchema,
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});
export type ProductImage = z.infer<typeof productImageSchema>;

export const productSchema = z.object({
  id: z.string(),
  /** URL-safe, used for SEO routes. */
  slug: z
    .string()
    .min(1)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'slug must be kebab-case'),
  title: localizedStringSchema,
  description: localizedStringSchema,
  brand: z.string().min(1),
  condition: productConditionSchema,
  refurbGrade: refurbGradeSchema.optional(),
  price: moneySchema,
  /** Optional pre-discount price for showing savings. */
  mrp: moneySchema.optional(),
  images: z.array(productImageSchema).default([]),
  inStock: z.boolean().default(true),
  ratingAvg: z.number().min(0).max(5).default(0),
  ratingCount: z.number().int().nonnegative().default(0),
  createdAt: z.string().datetime().optional(),
  updatedAt: z.string().datetime().optional(),
});
export type Product = z.infer<typeof productSchema>;

/* ------------------------------------------------------------------ */
/* API: pagination                                                    */
/* ------------------------------------------------------------------ */

/** Query params accepted by every list endpoint. Coerced from strings. */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const productListQuerySchema = paginationQuerySchema.extend({
  condition: productConditionSchema.optional(),
  brand: z.string().optional(),
  q: z.string().optional(),
});
export type ProductListQuery = z.infer<typeof productListQuerySchema>;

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
