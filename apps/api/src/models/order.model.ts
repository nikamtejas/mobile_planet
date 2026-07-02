import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

const orderItemSchema = new Schema(
  {
    sku: { type: String, required: true },
    productSlug: { type: String, required: true },
    title: { type: String, required: true },
    brand: { type: String, required: true },
    color: { type: String, required: true },
    ramGb: { type: Number, required: true },
    storageGb: { type: Number, required: true },
    unitPrice: { type: Number, required: true },
    qty: { type: Number, required: true },
    lineTotal: { type: Number, required: true },
  },
  { _id: false },
);

const addressSnapshotSchema = new Schema(
  {
    name: { type: String, required: true },
    phone: { type: String, required: true },
    line1: { type: String, required: true },
    line2: { type: String },
    city: { type: String, required: true },
    state: { type: String, required: true },
    pincode: { type: String, required: true },
  },
  { _id: false },
);

/** How the order is fulfilled: courier delivery (default) or in-store pickup. */
const fulfilmentSchema = new Schema(
  {
    mode: { type: String, enum: ['delivery', 'pickup'], default: 'delivery' },
    storeId: { type: Schema.Types.ObjectId, ref: 'StoreLocation' },
    storeName: { type: String },
    slot: { type: String }, // appointment window, e.g. "Fri, 4 Jul · 11:00 AM – 1:00 PM"
  },
  { _id: false },
);

const totalsSchema = new Schema(
  {
    subtotal: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    shipping: { type: Number, default: 0 },
    buybackAdjustment: { type: Number, default: 0 },
    total: { type: Number, required: true },
    taxableValue: { type: Number, required: true },
    gst: { type: Number, required: true },
    cgst: { type: Number, default: 0 },
    sgst: { type: Number, default: 0 },
    igst: { type: Number, default: 0 },
    gstRate: { type: Number, required: true },
    couponCode: { type: String },
  },
  { _id: false },
);

const timelineSchema = new Schema(
  {
    status: {
      type: String,
      enum: ['created', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'],
      required: true,
    },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const orderSchema = new Schema(
  {
    orderNo: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    items: { type: [orderItemSchema], required: true },
    address: { type: addressSnapshotSchema, required: true },
    fulfilment: { type: fulfilmentSchema, default: () => ({ mode: 'delivery' }) },
    totals: { type: totalsSchema, required: true },

    paymentMethod: { type: String, enum: ['cod', 'razorpay'], required: true },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded'],
      default: 'pending',
    },
    status: {
      type: String,
      enum: ['created', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'],
      default: 'created',
    },

    razorpayOrderId: { type: String },
    razorpayPaymentId: { type: String },
    razorpaySignature: { type: String },
    paidAt: { type: Date },
    buybackRequestId: { type: Schema.Types.ObjectId, ref: 'BuybackRequest' },

    // Refunds (Razorpay refund id, or manual for COD). Amount in paise.
    refundStatus: { type: String, enum: ['none', 'partial', 'full'], default: 'none' },
    refundId: { type: String },
    refundAmount: { type: Number, default: 0 },
    refundReason: { type: String },
    refundedAt: { type: Date },

    invoicePath: { type: String }, // local file path on disk
    timeline: { type: [timelineSchema], default: [] },
  },
  { timestamps: true },
);

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ razorpayOrderId: 1 });

export type Order = InferSchemaType<typeof orderSchema>;
export type OrderDoc = HydratedDocument<Order>;
export const OrderModel = model('Order', orderSchema);
