import { Router } from 'express';
import { productListQuerySchema, reviewInputSchema } from '@mobile-planet/types';
import type { ProductListQuery, ReviewInput } from '@mobile-planet/types';
import { validateQuery, validateBody } from '../middleware/validate';
import { requireAuth } from '../middleware/auth';
import type { AccessTokenPayload } from '../services/token.service';
import * as catalog from '../services/catalog.service';
import * as reviews from '../services/review.service';

export const productsRouter = Router();

/**
 * GET /api/products — paginated, sortable, filterable list.
 */
productsRouter.get('/', validateQuery(productListQuerySchema), async (_req, res, next) => {
  try {
    res.json(await catalog.listProducts(res.locals.validatedQuery as ProductListQuery));
  } catch (err) {
    next(err);
  }
});

/* ------- Reviews (nested under a product) ------- */

// Public: approved reviews. Overrides the router-level public cache header —
// this list must change the moment a review is moderated.
productsRouter.get('/:slug/reviews', async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ data: await reviews.listApproved(req.params.slug) });
  } catch (err) {
    next(err);
  }
});

// Auth: can the current user review this product?
productsRouter.get('/:slug/reviews/eligibility', requireAuth, async (req, res, next) => {
  try {
    const uid = (res.locals.auth as AccessTokenPayload).sub;
    res.json({ data: await reviews.getEligibility(uid, req.params.slug as string) });
  } catch (err) {
    next(err);
  }
});

// Auth: submit a review (verified buyers only) → pending moderation.
productsRouter.post(
  '/:slug/reviews',
  requireAuth,
  validateBody(reviewInputSchema),
  async (req, res, next) => {
    try {
      const uid = (res.locals.auth as AccessTokenPayload).sub;
      const body = res.locals.validatedBody as ReviewInput;
      res.status(201).json({ data: await reviews.createReview(uid, req.params.slug as string, body) });
    } catch (err) {
      next(err);
    }
  },
);

/** GET /api/products/:slug — full product detail with variants. */
productsRouter.get('/:slug', async (req, res, next) => {
  try {
    res.json({ data: await catalog.getProductBySlug(req.params.slug) });
  } catch (err) {
    next(err);
  }
});
