import { parse } from 'csv-parse/sync';
import * as XLSX from 'xlsx';
import type { SortOrder, Types } from 'mongoose';
import type { ZodError } from 'zod';
import {
  productImportRowSchema,
  type BrandDto,
  type CategoryDto,
  type ImportError,
  type ImportReport,
  type Paginated,
  type ProductCardDto,
  type ProductDetailDto,
  type ProductImage,
  type ProductImportRow,
  type ProductListQuery,
  type ProductSpecs,
  type RefurbGrade,
  type TypeaheadQuery,
  type VariantDto,
} from '@mobile-planet/types';
import { ApiError } from '../utils/errors';
import { escapeRegex } from '../utils/localize';
import { buildPaginationMeta, pageSkip } from '../utils/pagination';
import { BrandModel, type Brand } from '../models/brand.model';
import { CategoryModel, type Category } from '../models/category.model';
import { ProductModel, type Product } from '../models/product.model';
import { ProductVariantModel, type ProductVariant } from '../models/product-variant.model';

type Lean<T> = T & { _id: Types.ObjectId };

type StoredImage = { url: string; alt?: string | null; width?: number | null; height?: number | null };

/** Normalize stored image subdocs (null) to the API ProductImage shape (undefined). */
function mapImages(images: StoredImage[] | null | undefined): ProductImage[] {
  return (images ?? []).map((i) => ({
    url: i.url,
    ...(i.alt != null ? { alt: i.alt } : {}),
    ...(i.width != null ? { width: i.width } : {}),
    ...(i.height != null ? { height: i.height } : {}),
  }));
}

/* ------------------------------ Aggregates ------------------------------ */

/** Recompute a product's denormalized price/stock/option fields from its variants. */
export async function recomputeAggregates(productId: Types.ObjectId | string): Promise<void> {
  const variants = await ProductVariantModel.find({ productId }).lean();

  if (variants.length === 0) {
    await ProductModel.findByIdAndUpdate(productId, {
      price: 0,
      priceMax: 0,
      mrp: 0,
      discountPct: 0,
      inStock: false,
      ramOptions: [],
      storageOptions: [],
      variantCount: 0,
    });
    return;
  }

  const cheapest = variants.reduce((a, b) => (b.price < a.price ? b : a));
  const prices = variants.map((v) => v.price);
  const discountPct =
    cheapest.mrp > 0 ? Math.round(((cheapest.mrp - cheapest.price) / cheapest.mrp) * 100) : 0;

  await ProductModel.findByIdAndUpdate(productId, {
    price: Math.min(...prices),
    priceMax: Math.max(...prices),
    mrp: cheapest.mrp,
    discountPct,
    inStock: variants.some((v) => v.stock > 0),
    ramOptions: [...new Set(variants.map((v) => v.ramGb))].sort((a, b) => a - b),
    storageOptions: [...new Set(variants.map((v) => v.storageGb))].sort((a, b) => a - b),
    variantCount: variants.length,
  });
}

/* ------------------------------ DTO mappers ------------------------------ */

function toBrandDto(brand: Lean<Brand>): BrandDto {
  return {
    id: String(brand._id),
    name: brand.name,
    slug: brand.slug,
    ...(brand.logoUrl ? { logoUrl: brand.logoUrl } : {}),
    ...(brand.country ? { country: brand.country } : {}),
  };
}

function toCategoryDto(category: Lean<Category>): CategoryDto {
  return { id: String(category._id), name: category.name, slug: category.slug };
}

function toVariantDto(v: Lean<ProductVariant>): VariantDto {
  const discountPct = v.mrp > 0 ? Math.round(((v.mrp - v.price) / v.mrp) * 100) : 0;
  return {
    id: String(v._id),
    sku: v.sku,
    color: v.color,
    ramGb: v.ramGb,
    storageGb: v.storageGb,
    price: v.price,
    mrp: v.mrp,
    discountPct,
    stock: v.stock,
    inStock: v.stock > 0,
    images: mapImages(v.images),
  };
}

/** Stored specs subdocs carry nulls for unset keys; the API contract uses "absent". */
function cleanSpecs(s: NonNullable<Product['specs']>): ProductSpecs {
  return Object.fromEntries(
    Object.entries(s).filter(([, v]) => v !== undefined && v !== null),
  ) as ProductSpecs;
}

function toCardDto(p: Lean<Product>, brand: Lean<Brand> | undefined): ProductCardDto {
  const thumbnail = p.images?.[0]?.url;
  return {
    id: String(p._id),
    slug: p.slug,
    title: p.title,
    brand: brand ? brand.name : '',
    condition: p.condition,
    is5g: p.is5g,
    price: p.price,
    mrp: p.mrp,
    discountPct: p.discountPct,
    inStock: p.inStock,
    ratingAvg: p.ratingAvg,
    ratingCount: p.ratingCount,
    ...(p.refurb?.grade ? { refurbGrade: p.refurb.grade as RefurbGrade } : {}),
    ...(thumbnail ? { thumbnail } : {}),
  };
}

/* ------------------------------ Public reads ------------------------------ */

async function brandMapFor(products: Lean<Product>[]): Promise<Map<string, Lean<Brand>>> {
  const ids = [...new Set(products.map((p) => String(p.brandId)))];
  const brands = (await BrandModel.find({ _id: { $in: ids } }).lean()) as Lean<Brand>[];
  return new Map(brands.map((b) => [String(b._id), b]));
}

export async function listProducts(query: ProductListQuery): Promise<Paginated<ProductCardDto>> {
  const filter: Record<string, unknown> = { isActive: true };

  if (query.q) filter.$text = { $search: query.q };

  if (query.brand) {
    const brand = await BrandModel.findOne({ slug: query.brand }).lean();
    if (!brand) return emptyPage(query);
    filter.brandId = brand._id;
  }
  if (query.category) {
    const category = await CategoryModel.findOne({ slug: query.category }).lean();
    if (!category) return emptyPage(query);
    filter.categoryId = category._id;
  }
  if (query.condition) filter.condition = query.condition;
  if (query.ramGb) filter.ramOptions = query.ramGb;
  if (query.storageGb) filter.storageOptions = query.storageGb;
  if (query.is5g !== undefined) filter.is5g = query.is5g;
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    filter.price = {
      ...(query.minPrice !== undefined ? { $gte: query.minPrice } : {}),
      ...(query.maxPrice !== undefined ? { $lte: query.maxPrice } : {}),
    };
  }

  const useRelevance = Boolean(query.q) && (query.sort === 'relevance' || query.sort === undefined);
  const sortSpec = resolveSort(query.sort);

  const baseQuery = useRelevance
    ? ProductModel.find(filter, { score: { $meta: 'textScore' } }).sort({
        score: { $meta: 'textScore' },
      })
    : ProductModel.find(filter).sort(sortSpec);

  const [products, total] = await Promise.all([
    baseQuery
      .skip(pageSkip(query.page, query.limit))
      .limit(query.limit)
      .lean() as Promise<Lean<Product>[]>,
    ProductModel.countDocuments(filter),
  ]);

  const brands = await brandMapFor(products);
  return {
    data: products.map((p) => toCardDto(p, brands.get(String(p.brandId)))),
    meta: buildPaginationMeta({ page: query.page, limit: query.limit, total }),
  };
}

function resolveSort(sort: ProductListQuery['sort']): Record<string, SortOrder> {
  switch (sort) {
    case 'price_asc':
      return { price: 1 };
    case 'price_desc':
      return { price: -1 };
    case 'rating':
      return { ratingAvg: -1, ratingCount: -1 };
    case 'discount':
      return { discountPct: -1 };
    case 'newest':
    default:
      return { createdAt: -1 };
  }
}

function emptyPage(query: ProductListQuery): Paginated<ProductCardDto> {
  return {
    data: [],
    meta: buildPaginationMeta({ page: query.page, limit: query.limit, total: 0 }),
  };
}

export async function getProductBySlug(slug: string): Promise<ProductDetailDto> {
  const product = (await ProductModel.findOne({ slug, isActive: true }).lean()) as Lean<Product> | null;
  if (!product) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found');

  const [brand, category, variants] = await Promise.all([
    BrandModel.findById(product.brandId).lean() as Promise<Lean<Brand> | null>,
    product.categoryId
      ? (CategoryModel.findById(product.categoryId).lean() as Promise<Lean<Category> | null>)
      : Promise.resolve(null),
    ProductVariantModel.find({ productId: product._id }).sort({ price: 1 }).lean() as Promise<
      Lean<ProductVariant>[]
    >,
  ]);
  if (!brand) throw new ApiError(404, 'BRAND_NOT_FOUND', 'Product brand missing');

  const card = toCardDto(product, brand);
  return {
    ...card,
    description: product.description,
    tags: product.tags ?? [],
    brandRef: toBrandDto(brand),
    images: mapImages(product.images),
    variants: variants.map(toVariantDto),
    ramOptions: product.ramOptions ?? [],
    storageOptions: product.storageOptions ?? [],
    ...(category ? { category: toCategoryDto(category) } : {}),
    ...(product.specs ? { specs: cleanSpecs(product.specs) } : {}),
    ...(product.refurb
      ? {
          refurb: {
            grade: product.refurb.grade as RefurbGrade,
            warrantyDays: product.refurb.warrantyDays,
            ...(product.refurb.checkReport ? { checkReport: product.refurb.checkReport } : {}),
            ...(product.refurb.checklist
              ? {
                  checklist: product.refurb.checklist.map((c) => ({
                    label: c.label,
                    ok: c.ok,
                    ...(c.category ? { category: c.category } : {}),
                  })),
                }
              : {}),
          },
        }
      : {}),
  };
}

export async function typeahead(query: TypeaheadQuery): Promise<{ data: ProductCardDto[] }> {
  const rx = new RegExp(escapeRegex(query.q), 'i');
  const products = (await ProductModel.find({
    isActive: true,
    $or: [{ title: rx }, { tags: rx }],
  })
    .sort({ ratingCount: -1, price: 1 })
    .limit(query.limit)
    .lean()) as Lean<Product>[];

  const brands = await brandMapFor(products);
  return { data: products.map((p) => toCardDto(p, brands.get(String(p.brandId)))) };
}

/** Public list of brands (for the storefront brand rail / nav). */
export async function getBrands(): Promise<BrandDto[]> {
  const brands = (await BrandModel.find().sort({ name: 1 }).lean()) as Lean<Brand>[];
  return brands.map(toBrandDto);
}

/** Public list of categories. */
export async function getCategories(): Promise<CategoryDto[]> {
  const categories = (await CategoryModel.find().sort({ name: 1 }).lean()) as Lean<Category>[];
  return categories.map(toCategoryDto);
}

/* ------------------------------ Admin CRUD ------------------------------ */

// Admin responses go through the same DTO mappers as the public API so the
// client always sees `id` (raw lean docs only carry `_id`).
export async function createBrand(input: unknown): Promise<BrandDto> {
  const doc = await BrandModel.create(input as object);
  return toBrandDto(doc.toObject() as Lean<Brand>);
}
export async function listBrands(): Promise<BrandDto[]> {
  const brands = (await BrandModel.find().sort({ name: 1 }).lean()) as Lean<Brand>[];
  return brands.map(toBrandDto);
}
export async function updateBrand(id: string, input: object): Promise<BrandDto> {
  const brand = await BrandModel.findByIdAndUpdate(id, { $set: input }, { new: true });
  if (!brand) throw new ApiError(404, 'BRAND_NOT_FOUND', 'Brand not found');
  return toBrandDto(brand.toObject() as Lean<Brand>);
}
export async function deleteBrand(id: string) {
  const res = await BrandModel.findByIdAndDelete(id);
  if (!res) throw new ApiError(404, 'BRAND_NOT_FOUND', 'Brand not found');
}

export async function createCategory(input: object): Promise<CategoryDto> {
  const doc = await CategoryModel.create(input);
  return toCategoryDto(doc.toObject() as Lean<Category>);
}
export async function listCategories(): Promise<CategoryDto[]> {
  const categories = (await CategoryModel.find().sort({ name: 1 }).lean()) as Lean<Category>[];
  return categories.map(toCategoryDto);
}
export async function updateCategory(id: string, input: object): Promise<CategoryDto> {
  const category = await CategoryModel.findByIdAndUpdate(id, { $set: input }, { new: true });
  if (!category) throw new ApiError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
  return toCategoryDto(category.toObject() as Lean<Category>);
}
export async function deleteCategory(id: string) {
  const res = await CategoryModel.findByIdAndDelete(id);
  if (!res) throw new ApiError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
}

export async function createProduct(input: object) {
  const product = await ProductModel.create(input);
  await recomputeAggregates(product._id);
  return product;
}
export async function updateProduct(id: string, input: object) {
  const product = await ProductModel.findByIdAndUpdate(id, { $set: input }, { new: true });
  if (!product) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
  return product;
}
export async function deleteProduct(id: string) {
  const product = await ProductModel.findByIdAndDelete(id);
  if (!product) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
  await ProductVariantModel.deleteMany({ productId: id });
}

export async function createVariant(productId: string, input: object) {
  const product = await ProductModel.findById(productId);
  if (!product) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
  const variant = await ProductVariantModel.create({ ...input, productId });
  await recomputeAggregates(productId);
  return variant;
}
export async function updateVariant(id: string, input: object) {
  const variant = await ProductVariantModel.findByIdAndUpdate(
    id,
    { $set: input },
    { new: true, runValidators: true },
  );
  if (!variant) throw new ApiError(404, 'VARIANT_NOT_FOUND', 'Variant not found');
  await recomputeAggregates(variant.productId);
  return variant;
}
export async function deleteVariant(id: string) {
  const variant = await ProductVariantModel.findByIdAndDelete(id);
  if (!variant) throw new ApiError(404, 'VARIANT_NOT_FOUND', 'Variant not found');
  await recomputeAggregates(variant.productId);
}

/* ------------------------- CSV / Excel bulk import ------------------------- */

function zodMessage(err: ZodError): string {
  return err.issues.map((i) => `${i.path.join('.') || 'row'}: ${i.message}`).join('; ');
}

/** Collect the spec columns present on a row into a `specs` subdoc (or null). */
function specsFromRow(r: ProductImportRow): ProductSpecs | null {
  const entries = Object.entries({
    displaySizeInch: r.displaySizeInch,
    displayType: r.displayType,
    refreshRateHz: r.refreshRateHz,
    resolution: r.resolution,
    processor: r.processor,
    rearCamera: r.rearCamera,
    frontCamera: r.frontCamera,
    batteryMah: r.batteryMah,
    chargingW: r.chargingW,
    os: r.os,
    weightG: r.weightG,
    sim: r.sim,
    expandableStorage: r.expandableStorage,
    nfc: r.nfc,
  }).filter(([, v]) => v !== undefined);
  return entries.length > 0 ? (Object.fromEntries(entries) as ProductSpecs) : null;
}

export async function importProductsCsv(csvText: string): Promise<ImportReport> {
  let records: Record<string, string>[];
  try {
    records = parse(csvText, { columns: true, skip_empty_lines: true, trim: true }) as Record<
      string,
      string
    >[];
  } catch (e) {
    throw new ApiError(422, 'CSV_PARSE_ERROR', e instanceof Error ? e.message : 'Invalid CSV');
  }
  return importProductRecords(records);
}

/** Excel (.xlsx/.xls) upload: first worksheet, header row = the same column
 *  names as the CSV. Cells are normalised to trimmed strings so both formats
 *  share one validation/import path. */
export async function importProductsExcel(buffer: Buffer): Promise<ImportReport> {
  let records: Record<string, string>[];
  try {
    const wb = XLSX.read(buffer, { type: 'buffer' });
    const sheetName = wb.SheetNames[0];
    const sheet = sheetName ? wb.Sheets[sheetName] : undefined;
    if (!sheet) throw new Error('The workbook has no sheets');
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      raw: false, // formatted strings, not raw cell values
      defval: '', // blank cells arrive as '' like CSV
    });
    records = rows.map((row) =>
      Object.fromEntries(
        Object.entries(row).map(([k, v]) => [k.trim(), String(v ?? '').trim()]),
      ),
    );
  } catch (e) {
    throw new ApiError(
      422,
      'EXCEL_PARSE_ERROR',
      e instanceof Error ? e.message : 'Invalid Excel file',
    );
  }
  return importProductRecords(records);
}

async function importProductRecords(records: Record<string, string>[]): Promise<ImportReport> {
  const errors: ImportError[] = [];
  const validRows: { row: number; data: ReturnType<typeof productImportRowSchema.parse> }[] = [];

  records.forEach((rec, i) => {
    const rowNum = i + 2; // header is row 1
    const parsed = productImportRowSchema.safeParse(rec);
    if (!parsed.success) {
      errors.push({ row: rowNum, message: zodMessage(parsed.error) });
      return;
    }
    validRows.push({ row: rowNum, data: parsed.data });
  });

  // Group rows by product slug.
  const groups = new Map<string, typeof validRows>();
  for (const vr of validRows) {
    const list = groups.get(vr.data.slug) ?? [];
    list.push(vr);
    groups.set(vr.data.slug, list);
  }

  let importedProducts = 0;
  let importedVariants = 0;
  const affected = new Set<string>();

  for (const [slug, rows] of groups) {
    const first = rows[0]!.data;

    const brand = await BrandModel.findOne({ slug: first.brandSlug });
    if (!brand) {
      rows.forEach((r) => errors.push({ row: r.row, message: `brand not found: ${first.brandSlug}` }));
      continue;
    }
    let categoryId: Types.ObjectId | undefined;
    if (first.categorySlug) {
      const category = await CategoryModel.findOne({ slug: first.categorySlug });
      if (!category) {
        rows.forEach((r) =>
          errors.push({ row: r.row, message: `category not found: ${first.categorySlug}` }),
        );
        continue;
      }
      categoryId = category._id;
    }

    const set: Record<string, unknown> = {
      title: first.title,
      description: first.description,
      brandId: brand._id,
      condition: first.condition,
      tags: first.tags ? first.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
      is5g: first.is5g ?? false,
    };
    if (categoryId) set.categoryId = categoryId;
    if (first.condition === 'refurbished' && first.refurbGrade && first.warrantyDays) {
      set.refurb = {
        grade: first.refurbGrade,
        warrantyDays: first.warrantyDays,
        ...(first.checkReport ? { checkReport: first.checkReport } : {}),
      };
    }
    const specs = specsFromRow(first);
    if (specs) set.specs = specs;

    const product = await ProductModel.findOneAndUpdate({ slug }, { $set: set }, { upsert: true, new: true });
    if (!product) continue;
    importedProducts += 1;

    for (const r of rows) {
      const d = r.data;
      try {
        await ProductVariantModel.findOneAndUpdate(
          { sku: d.sku },
          {
            $set: {
              productId: product._id,
              sku: d.sku,
              color: d.color,
              ramGb: d.ramGb,
              storageGb: d.storageGb,
              mrp: d.mrp,
              price: d.price,
              stock: d.stock,
            },
          },
          { upsert: true, new: true, runValidators: true },
        );
        importedVariants += 1;
      } catch (e) {
        errors.push({ row: r.row, message: e instanceof Error ? e.message : 'variant upsert failed' });
      }
    }
    affected.add(String(product._id));
  }

  for (const id of affected) {
    await recomputeAggregates(id);
  }

  return {
    importedProducts,
    importedVariants,
    failedRows: errors.length,
    errors,
  };
}
