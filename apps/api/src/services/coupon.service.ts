import { ApiError } from '../utils/errors';
import { CouponModel, type CouponDoc } from '../models/coupon.model';
import type { CouponLike } from './pricing.service';

export function couponToLike(coupon: CouponDoc): CouponLike {
  return {
    code: coupon.code,
    type: coupon.type as 'percent' | 'flat',
    value: coupon.value,
    minCartAmount: coupon.minCartAmount ?? 0,
    maxDiscount: coupon.maxDiscount ?? null,
  };
}

/** Validate a coupon for a subtotal (paise) + optional user. Throws ApiError if invalid. */
export async function validateCoupon(
  code: string,
  subtotal: number,
  userId?: string,
): Promise<CouponDoc> {
  const coupon = await CouponModel.findOne({ code: code.toUpperCase() });
  if (!coupon || !coupon.active) {
    throw new ApiError(404, 'COUPON_INVALID', 'Coupon not found or inactive');
  }
  if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) {
    throw new ApiError(400, 'COUPON_EXPIRED', 'This coupon has expired');
  }
  if (subtotal < (coupon.minCartAmount ?? 0)) {
    const shortfall = Math.ceil(((coupon.minCartAmount ?? 0) - subtotal) / 100);
    throw new ApiError(400, 'COUPON_MIN_CART', `Add ₹${shortfall} more to use this coupon`);
  }
  if (coupon.usageLimit != null && (coupon.usedCount ?? 0) >= coupon.usageLimit) {
    throw new ApiError(400, 'COUPON_EXHAUSTED', 'This coupon has reached its usage limit');
  }
  if (userId && coupon.perUserLimit != null) {
    const used = coupon.usedBy?.get(userId) ?? 0;
    if (used >= coupon.perUserLimit) {
      throw new ApiError(400, 'COUPON_USER_LIMIT', 'You have already used this coupon');
    }
  }
  return coupon;
}

/** Record a coupon redemption (global + per-user). Call after successful order. */
export async function redeemCoupon(coupon: CouponDoc, userId: string): Promise<void> {
  coupon.usedCount = (coupon.usedCount ?? 0) + 1;
  const map = coupon.usedBy ?? new Map<string, number>();
  map.set(userId, (map.get(userId) ?? 0) + 1);
  coupon.usedBy = map;
  await coupon.save();
}
