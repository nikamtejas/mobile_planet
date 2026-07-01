import type { OrderTotals } from '@mobile-planet/types';
import { env } from '../config/env';

export interface CouponLike {
  code: string;
  type: 'percent' | 'flat';
  value: number;
  minCartAmount: number;
  maxDiscount?: number | null;
}

/** Discount in paise for a GST-inclusive subtotal (never exceeds subtotal). */
export function computeDiscount(subtotal: number, coupon: CouponLike | null): number {
  if (!coupon || subtotal < coupon.minCartAmount) return 0;
  let d = coupon.type === 'percent' ? Math.floor((subtotal * coupon.value) / 100) : coupon.value;
  if (coupon.maxDiscount != null) d = Math.min(d, coupon.maxDiscount);
  return Math.max(0, Math.min(d, subtotal));
}

/**
 * Compute order totals. Prices are GST-inclusive, so tax is backed out of the
 * payable amount. Intra-state → CGST+SGST, inter-state → IGST.
 */
export function computeTotals(args: {
  subtotal: number;
  coupon: CouponLike | null;
  deliveryState: string;
  buybackAdjustment?: number;
}): OrderTotals {
  const { subtotal, coupon, deliveryState } = args;
  const discount = computeDiscount(subtotal, coupon);
  const payable = subtotal - discount;
  const shipping = env.FREE_SHIPPING || payable === 0 ? 0 : env.SHIPPING_FEE;

  // GST is charged on the goods (before any trade-in credit).
  const goods = payable + shipping;
  const gstRate = env.GST_RATE;
  const taxableValue = Math.round((goods * 100) / (100 + gstRate));
  const gst = goods - taxableValue;

  const intraState = deliveryState.trim().toLowerCase() === env.STORE_STATE.trim().toLowerCase();
  const cgst = intraState ? Math.round(gst / 2) : 0;
  const sgst = intraState ? gst - cgst : 0;
  const igst = intraState ? 0 : gst;

  // Trade-in credit reduces the amount payable (capped at the goods value).
  const buybackAdjustment = Math.max(0, Math.min(args.buybackAdjustment ?? 0, goods));
  const total = goods - buybackAdjustment;

  return {
    subtotal,
    discount,
    shipping,
    buybackAdjustment,
    total,
    taxableValue,
    gst,
    cgst,
    sgst,
    igst,
    gstRate,
    ...(coupon ? { couponCode: coupon.code } : {}),
  };
}
