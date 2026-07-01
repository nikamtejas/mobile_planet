import { Router } from 'express';
import { couponInputSchema, couponUpdateSchema } from '@mobile-planet/types';
import type { CouponInput } from '@mobile-planet/types';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import * as coupons from '../services/coupon.service';

export const couponsAdminRouter = Router();
// Coupons live with the catalog/merchandising role.
couponsAdminRouter.use(requireAuth, requireRole('admin', 'catalog'));

couponsAdminRouter.get('/', async (_req, res, next) => {
  try {
    res.json({ data: await coupons.listCoupons() });
  } catch (err) {
    next(err);
  }
});

couponsAdminRouter.post('/', validateBody(couponInputSchema), async (_req, res, next) => {
  try {
    const dto = await coupons.createCoupon(res.locals.validatedBody as CouponInput);
    res.status(201).json({ data: dto });
  } catch (err) {
    next(err);
  }
});

couponsAdminRouter.patch('/:id', validateBody(couponUpdateSchema), async (req, res, next) => {
  try {
    const dto = await coupons.updateCoupon(
      req.params.id as string,
      res.locals.validatedBody as Partial<CouponInput>,
    );
    res.json({ data: dto });
  } catch (err) {
    next(err);
  }
});

couponsAdminRouter.delete('/:id', async (req, res, next) => {
  try {
    await coupons.deleteCoupon(req.params.id as string);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
