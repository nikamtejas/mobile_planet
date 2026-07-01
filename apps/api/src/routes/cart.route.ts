import { Router } from 'express';
import { cartItemInputSchema, cartQtySchema, couponApplySchema } from '@mobile-planet/types';
import type { CartItemInput, CartQty, CouponApply } from '@mobile-planet/types';
import { resolveCartOwner } from '../middleware/cart-identity';
import { validateBody } from '../middleware/validate';
import { ApiError } from '../utils/errors';
import * as cart from '../services/cart.service';

export const cartRouter = Router();
cartRouter.use(resolveCartOwner);

function owner(res: { locals: Record<string, unknown> }): string {
  return res.locals.cartOwner as string;
}
function userId(res: { locals: Record<string, unknown> }): string | undefined {
  return res.locals.userId as string | undefined;
}

cartRouter.get('/', async (_req, res, next) => {
  try {
    const doc = await cart.getOrCreateCart(owner(res));
    res.json(await cart.buildCartDto(doc, userId(res)));
  } catch (err) {
    next(err);
  }
});

cartRouter.post('/items', validateBody(cartItemInputSchema), async (_req, res, next) => {
  try {
    const { sku, qty } = res.locals.validatedBody as CartItemInput;
    const doc = await cart.addItem(owner(res), sku, qty);
    res.json(await cart.buildCartDto(doc, userId(res)));
  } catch (err) {
    next(err);
  }
});

cartRouter.patch('/items/:sku', validateBody(cartQtySchema), async (req, res, next) => {
  try {
    const { qty } = res.locals.validatedBody as CartQty;
    const doc = await cart.setQty(owner(res), req.params.sku as string, qty);
    res.json(await cart.buildCartDto(doc, userId(res)));
  } catch (err) {
    next(err);
  }
});

cartRouter.delete('/items/:sku', async (req, res, next) => {
  try {
    const doc = await cart.removeItem(owner(res), req.params.sku as string);
    res.json(await cart.buildCartDto(doc, userId(res)));
  } catch (err) {
    next(err);
  }
});

cartRouter.post('/coupon', validateBody(couponApplySchema), async (_req, res, next) => {
  try {
    const { code } = res.locals.validatedBody as CouponApply;
    const doc = await cart.applyCoupon(owner(res), code, userId(res));
    res.json(await cart.buildCartDto(doc, userId(res)));
  } catch (err) {
    next(err);
  }
});

cartRouter.delete('/coupon', async (_req, res, next) => {
  try {
    const doc = await cart.removeCoupon(owner(res));
    res.json(await cart.buildCartDto(doc, userId(res)));
  } catch (err) {
    next(err);
  }
});

// Merge the guest cart (X-Cart-Id) into the authenticated user's cart on login.
cartRouter.post('/merge', async (req, res, next) => {
  try {
    const uid = userId(res);
    if (!uid) throw new ApiError(401, 'UNAUTHORIZED', 'Login required to merge cart');
    const guestId = req.header('x-cart-id');
    if (guestId && /^[a-f0-9]{16,}$/i.test(guestId)) {
      await cart.mergeCarts(`user:${uid}`, `guest:${guestId}`);
    }
    const doc = await cart.getOrCreateCart(`user:${uid}`);
    res.json(await cart.buildCartDto(doc, uid));
  } catch (err) {
    next(err);
  }
});
