import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

const deductionSchema = new Schema(
  { label: { type: String, required: true }, amount: { type: Number, required: true } },
  { _id: false },
);

const quoteSchema = new Schema(
  {
    base: { type: Number, required: true },
    deductions: { type: [deductionSchema], default: [] },
    finalQuote: { type: Number, required: true },
    expiresAt: { type: Date, required: true },
  },
  { _id: false },
);

const answerSchema = new Schema(
  { key: { type: String, required: true }, value: { type: String, required: true } },
  { _id: false },
);

const addressSnapshotSchema = new Schema(
  {
    name: String,
    phone: String,
    line1: String,
    line2: String,
    city: String,
    state: String,
    pincode: String,
  },
  { _id: false },
);

const timelineSchema = new Schema(
  {
    status: { type: String, required: true },
    at: { type: Date, default: Date.now },
    note: { type: String },
  },
  { _id: false },
);

const buybackRequestSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    device: {
      brandId: { type: Schema.Types.ObjectId, ref: 'Brand' },
      productId: { type: Schema.Types.ObjectId, ref: 'Product' },
      brand: { type: String, required: true },
      model: { type: String, required: true },
      variant: { type: String, required: true },
      sku: { type: String, required: true },
    },
    answers: { type: [answerSchema], default: [] },
    quote: { type: quoteSchema, required: true },
    revisedQuote: {
      type: new Schema(
        { amount: { type: Number, required: true }, note: String, at: { type: Date, default: Date.now } },
        { _id: false },
      ),
    },
    fulfilment: {
      mode: { type: String, enum: ['pickup', 'dropoff'], required: true },
      slot: { type: String, required: true },
      address: { type: addressSnapshotSchema },
    },
    payout: {
      mode: { type: String, enum: ['cash', 'adjust'], required: true },
      ref: { type: String },
    },
    status: {
      type: String,
      enum: [
        'quoted',
        'scheduled',
        'inspected',
        'revised',
        'accepted',
        'rejected',
        'paid',
        'adjusted',
        'cancelled',
      ],
      default: 'quoted',
    },
    appliedToOrderId: { type: Schema.Types.ObjectId, ref: 'Order' },
    refurbishedProductId: { type: Schema.Types.ObjectId, ref: 'Product' },
    timeline: { type: [timelineSchema], default: [] },
  },
  { timestamps: true },
);

buybackRequestSchema.index({ userId: 1, createdAt: -1 });
buybackRequestSchema.index({ status: 1, createdAt: -1 });

export type BuybackRequest = InferSchemaType<typeof buybackRequestSchema>;
export type BuybackRequestDoc = HydratedDocument<BuybackRequest>;
export const BuybackRequestModel = model('BuybackRequest', buybackRequestSchema);
