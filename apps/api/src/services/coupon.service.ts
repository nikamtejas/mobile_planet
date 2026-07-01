import type { CouponDto, CouponInput, CouponType } from '@mobile-planet/types';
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

/* ----------------------------- Admin CRUD ----------------------------- */
interface CouponLean {
  _id: unknown;
  code: string;
  type: string;
  value: number;
  minCartAmount?: number;
  maxDiscount?: number | null;
  expiresAt?: Date | null;
  usageLimit?: number | null;
  perUserLimit?: number | null;
  usedCount?: number;
  active?: boolean;
}

export function toCouponDto(c: CouponLean): CouponDto {
  return {
    id: String(c._id),
    code: c.code,
    type: c.type as CouponType,
    value: c.value,
    minCartAmount: c.minCartAmount ?? 0,
    usedCount: c.usedCount ?? 0,
    active: c.active ?? true,
    ...(c.maxDiscount != null ? { maxDiscount: c.maxDiscount } : {}),
    ...(c.expiresAt ? { expiresAt: c.expiresAt.toISOString() } : {}),
    ...(c.usageLimit != null ? { usageLimit: c.usageLimit } : {}),
    ...(c.perUserLimit != null ? { perUserLimit: c.perUserLimit } : {}),
  };
}

export async function listCoupons(): Promise<CouponDto[]> {
  const rows = (await CouponModel.find().sort({ createdAt: -1 }).lean()) as unknown as CouponLean[];
  return rows.map(toCouponDto);
}

function toDbFields(input: Partial<CouponInput>): Record<string, unknown> {
  const { expiresAt, ...rest } = input;
  return { ...rest, ...(expiresAt !== undefined ? { expiresAt: new Date(expiresAt) } : {}) };
}

export async function createCoupon(input: CouponInput): Promise<CouponDto> {
  const exists = await CouponModel.findOne({ code: input.code.toUpperCase() });
  if (exists) throw new ApiError(409, 'COUPON_EXISTS', 'A coupon with this code already exists');
  const doc = await CouponModel.create(toDbFields(input));
  return toCouponDto(doc.toObject() as unknown as CouponLean);
}

export async function updateCoupon(id: string, input: Partial<CouponInput>): Promise<CouponDto> {
  const doc = await CouponModel.findByIdAndUpdate(id, toDbFields(input), {
    new: true,
    runValidators: true,
  });
  if (!doc) throw new ApiError(404, 'COUPON_NOT_FOUND', 'Coupon not found');
  return toCouponDto(doc.toObject() as unknown as CouponLean);
}

export async function deleteCoupon(id: string): Promise<void> {
  const doc = await CouponModel.findByIdAndDelete(id);
  if (!doc) throw new ApiError(404, 'COUPON_NOT_FOUND', 'Coupon not found');
}
