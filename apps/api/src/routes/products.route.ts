import { Router } from 'express';
import { productListQuerySchema } from '@mobile-planet/types';
import type { ProductListQuery } from '@mobile-planet/types';
import { validateQuery } from '../middleware/validate';
import { ProductModel } from '../models/product.model';
import { buildPaginationMeta, pageSkip } from '../utils/pagination';

export const productsRouter = Router();

/**
 * GET /api/products
 * Paginated, filterable list. Query is validated + coerced by zod.
 * Every filter/sort path is backed by an index (see product.model.ts).
 */
productsRouter.get('/', validateQuery(productListQuerySchema), async (_req, res, next) => {
  try {
    const { page, limit, condition, brand, q } = res.locals.validatedQuery as ProductListQuery;

    const filter: Record<string, unknown> = {};
    if (condition) filter.condition = condition;
    if (brand) filter.brand = brand;
    if (q) filter.$text = { $search: q };

    const [data, total] = await Promise.all([
      ProductModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(pageSkip(page, limit))
        .limit(limit)
        .lean()
        .exec(),
      ProductModel.countDocuments(filter).exec(),
    ]);

    res.json({ data, meta: buildPaginationMeta({ page, limit, total }) });
  } catch (err) {
    next(err);
  }
});

/** GET /api/products/:slug — single product by SEO slug. */
productsRouter.get('/:slug', async (req, res, next) => {
  try {
    const product = await ProductModel.findOne({ slug: req.params.slug }).lean().exec();
    if (!product) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found' } });
      return;
    }
    res.json({ data: product });
  } catch (err) {
    next(err);
  }
});
