import { Router } from 'express';
import { productListQuerySchema } from '@mobile-planet/types';
import type { ProductListQuery } from '@mobile-planet/types';
import { validateQuery } from '../middleware/validate';
import * as catalog from '../services/catalog.service';

export const productsRouter = Router();

/**
 * GET /api/products
 * Paginated, sortable, filterable (brand, category, price band, ramGb, storageGb, 5G, condition).
 * Filters/sorts hit denormalized, indexed fields on the products collection.
 */
productsRouter.get('/', validateQuery(productListQuerySchema), async (_req, res, next) => {
  try {
    res.json(await catalog.listProducts(res.locals.validatedQuery as ProductListQuery));
  } catch (err) {
    next(err);
  }
});

/** GET /api/products/:slug — full product detail with variants. */
productsRouter.get('/:slug', async (req, res, next) => {
  try {
    res.json({ data: await catalog.getProductBySlug(req.params.slug) });
  } catch (err) {
    next(err);
  }
});
