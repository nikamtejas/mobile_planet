import { Router } from 'express';
import { reviewModerateSchema } from '@mobile-planet/types';
import type { ReviewModerate } from '@mobile-planet/types';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import * as reviews from '../services/review.service';

export const reviewsAdminRouter = Router();
reviewsAdminRouter.use(requireAuth, requireRole('admin', 'catalog'));

reviewsAdminRouter.get('/', async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    res.json({ data: await reviews.adminList(status) });
  } catch (err) {
    next(err);
  }
});

reviewsAdminRouter.patch('/:id', validateBody(reviewModerateSchema), async (req, res, next) => {
  try {
    const { status } = res.locals.validatedBody as ReviewModerate;
    res.json({ data: await reviews.moderate(req.params.id as string, status) });
  } catch (err) {
    next(err);
  }
});
