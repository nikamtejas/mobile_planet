import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

const couponSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    type: { type: String, enum: ['percent', 'flat'], required: true },
    value: { type: Number, required: true }, // percent (1-100) or flat paise
    minCartAmount: { type: Number, default: 0 }, // paise
    maxDiscount: { type: Number }, // paise cap for percent coupons
    expiresAt: { type: Date },
    usageLimit: { type: Number }, // global cap
    perUserLimit: { type: Number }, // per-user cap
    usedCount: { type: Number, default: 0 },
    usedBy: { type: Map, of: Number, default: {} }, // userId -> times used
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type Coupon = InferSchemaType<typeof couponSchema>;
export type CouponDoc = HydratedDocument<Coupon>;
export const CouponModel = model('Coupon', couponSchema);
