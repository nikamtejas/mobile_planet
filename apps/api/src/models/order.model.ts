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

const SHIPMENT_STATUSES = [
  'booked',
  'picked_up',
  'in_transit',
  'out_for_delivery',
  'delivered',
  'failed',
];

const shipmentEventSchema = new Schema(
  {
    status: { type: String, enum: SHIPMENT_STATUSES, required: true },
    at: { type: Date, default: Date.now },
    location: { type: String },
    note: { type: String },
  },
  { _id: false },
);

/** Forward shipment: booked with the carrier when the order ships, then
 *  tracked milestone by milestone (Amazon-style) until the agent hands it
 *  over against the customer's delivery OTP. */
const shipmentSchema = new Schema(
  {
    carrier: { type: String, enum: ['internal', 'bluedart', 'dhl'], default: 'internal' },
    trackingId: { type: String, required: true },
    status: { type: String, enum: SHIPMENT_STATUSES, default: 'booked' },
    agentName: { type: String },
    agentPhone: { type: String },
    lastLocation: { type: String },
    expectedAt: { type: Date }, // estimated delivery date
    deliveredAt: { type: Date },
    attempts: { type: Number, default: 0 }, // failed delivery attempts
    otp: { type: String }, // 4-digit handover code the customer shares
    events: { type: [shipmentEventSchema], default: [] },
  },
  { _id: false },
);

const PICKUP_STATUSES = ['scheduled', 'agent_assigned', 'out_for_pickup', 'picked_up', 'failed'];

const returnPickupEventSchema = new Schema(
  {
    status: { type: String, enum: PICKUP_STATUSES, required: true },
    at: { type: Date, default: Date.now },
    location: { type: String },
    note: { type: String },
  },
  { _id: false },
);

/** Reverse pickup for a return: booked through a carrier adapter on approval
 *  ('internal' field team today, DHL later), then tracked milestone by
 *  milestone so the customer sees agent/location/ETA like a forward shipment. */
const returnPickupSchema = new Schema(
  {
    carrier: { type: String, enum: ['internal', 'bluedart', 'dhl'], default: 'internal' },
    trackingId: { type: String, required: true },
    status: { type: String, enum: PICKUP_STATUSES, default: 'scheduled' },
    agentName: { type: String },
    agentPhone: { type: String },
    lastLocation: { type: String }, // last reported agent location
    expectedAt: { type: Date }, // when the customer should expect the agent
    events: { type: [returnPickupEventSchema], default: [] },
  },
  { _id: false },
);

/** Customer-initiated return: money back ('refund') or store credit ('exchange').
 *  requested → approved (item travels back) → received (refund/credit issued),
 *  or rejected. The item returns via courier pickup or store drop-off. */
const returnRequestSchema = new Schema(
  {
    type: { type: String, enum: ['refund', 'exchange'], required: true },
    status: {
      type: String,
      enum: ['requested', 'approved', 'received', 'rejected'],
      default: 'requested',
    },
    reason: { type: String, required: true },
    method: { type: String, enum: ['pickup', 'dropoff'], default: 'pickup' },
    storeId: { type: Schema.Types.ObjectId, ref: 'StoreLocation' }, // dropoff only
    storeName: { type: String },
    dropSlot: { type: String }, // appointment window, e.g. "Fri, 4 Jul · 11:00 AM – 1:00 PM"
    requestedAt: { type: Date, default: Date.now },
    receivedAt: { type: Date },
    resolvedAt: { type: Date },
    creditCouponCode: { type: String }, // exchange: coupon issued once received
    pickup: { type: returnPickupSchema }, // pickup returns: booked on approval
  },
  { _id: false },
);

/** Customer-provided payout destination for COD refunds: a UPI ID, or a bank
 *  account (holder name + account number + IFSC). */
const refundDestinationSchema = new Schema(
  {
    mode: { type: String, enum: ['upi', 'bank'], required: true },
    upiId: { type: String },
    accountHolder: { type: String },
    accountNumber: { type: String },
    ifsc: { type: String },
    submittedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

/** One tracked refund. Manual (COD) payouts stay 'initiated' until ops confirms
 *  the transfer; Razorpay refunds and RazorpayX payouts are 'processing' until
 *  the gateway reports processed. Amounts in paise. */
const refundRecordSchema = new Schema(
  {
    refundId: { type: String, required: true },
    gateway: {
      type: String,
      enum: ['razorpay', 'razorpayx', 'manual', 'store_credit'],
      required: true,
    },
    amount: { type: Number, required: true },
    status: {
      type: String,
      enum: ['initiated', 'processing', 'completed', 'failed'],
      default: 'initiated',
    },
    reason: { type: String },
    initiatedAt: { type: Date, default: Date.now },
    expectedBy: { type: Date }, // when the customer should see the money
    completedAt: { type: Date },
    failReason: { type: String },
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

    // Delivery promise shown at checkout; the shipment carries the live EDD.
    promisedAt: { type: Date },
    shipment: { type: shipmentSchema },
    buybackRequestId: { type: Schema.Types.ObjectId, ref: 'BuybackRequest' },

    // Refund aggregates (kept in sync with the `refunds` records below).
    refundStatus: { type: String, enum: ['none', 'partial', 'full'], default: 'none' },
    refundId: { type: String },
    refundAmount: { type: Number, default: 0 },
    refundReason: { type: String },
    refundedAt: { type: Date },

    // Individual tracked refunds (an order can accumulate several partials).
    refunds: { type: [refundRecordSchema], default: [] },

    // COD refunds: where the customer wants the money paid out.
    refundDestination: { type: refundDestinationSchema },

    returnRequest: { type: returnRequestSchema },

    invoicePath: { type: String }, // local file path on disk
    timeline: { type: [timelineSchema], default: [] },
  },
  { timestamps: true },
);

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ razorpayOrderId: 1 });
// Backs the admin console's default (unfiltered) recency listing and the
// dashboard's date-ranged aggregations.
orderSchema.index({ createdAt: -1 });
// Backs the admin console's status filter (most common admin query).
orderSchema.index({ status: 1, createdAt: -1 });

export type Order = InferSchemaType<typeof orderSchema>;
export type OrderDoc = HydratedDocument<Order>;
export const OrderModel = model('Order', orderSchema);
