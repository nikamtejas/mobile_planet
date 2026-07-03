import crypto from 'node:crypto';
import type {
  AddressDto,
  AdminOrderQuery,
  CreateOrderInput,
  OrderDto,
  OrderStatus,
  Paginated,
  PaymentMethod,
  PaymentStatus,
  RazorpayHandoff,
  RefundInput,
} from '@mobile-planet/types';
import { ApiError } from '../utils/errors';
import { buildPaginationMeta, pageSkip } from '../utils/pagination';
import { OrderModel, type OrderDoc } from '../models/order.model';
import { AddressModel } from '../models/address.model';
import { UserModel } from '../models/user.model';
import { CouponModel } from '../models/coupon.model';
import { clearCart, getOrCreateCart, resolveLines } from './cart.service';
import { recomputeAggregates } from './catalog.service';
import { ProductVariantModel } from '../models/product-variant.model';
import { computeTotals } from './pricing.service';
import { couponToLike, redeemCoupon, validateCoupon } from './coupon.service';
import { createRazorpayOrder, publicKeyId, refundPayment } from './razorpay.service';
import { generateInvoice } from './invoice.service';
import { notifyOrderConfirmed, notifyUserEmail } from './notification.service';
import { getApplicableBuyback, markBuybackAdjusted } from './buyback.service';
import { assertStoreStock, consumeStoreStock } from './store.service';
import { StoreLocationModel } from '../models/store-location.model';

function genOrderNo(): string {
  return `MP-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

/** Invoice + notifications + cart clear. Runs on COD confirm and on webhook-verified payment. */
async function fulfil(order: OrderDoc, userId: string): Promise<void> {
  // Decrement inventory for each ordered variant, then refresh product aggregates
  // (so a variant hitting 0 flips the product's in-stock flag).
  const affected = new Set<string>();
  for (const item of order.items) {
    const v = await ProductVariantModel.findOneAndUpdate(
      { sku: item.sku },
      { $inc: { stock: -item.qty } },
      { new: true },
    );
    if (v) affected.add(String(v.productId));
  }
  for (const pid of affected) await recomputeAggregates(pid);

  // Pickup orders also consume the chosen store's shelf stock.
  if (order.fulfilment?.mode === 'pickup' && order.fulfilment.storeId) {
    await consumeStoreStock(
      String(order.fulfilment.storeId),
      order.items.map((i) => ({ sku: i.sku, qty: i.qty })),
    );
  }

  try {
    order.invoicePath = await generateInvoice(order);
    await order.save();
  } catch (err) {
    console.error('Invoice generation failed:', err);
  }
  const user = await UserModel.findById(userId).lean();
  await notifyOrderConfirmed(order, user?.mobile ?? undefined, user?.email ?? undefined);
  await clearCart(`user:${userId}`);
}

export async function createOrder(
  userId: string,
  input: CreateOrderInput,
): Promise<{ order: OrderDoc; razorpay?: RazorpayHandoff }> {
  // Fulfilment: courier delivery to a saved address, OR in-store pickup at an
  // appointment slot. For pickup the store's address becomes the billing/GST
  // address (the sale happens in that state).
  const pickupStore = input.pickup
    ? await StoreLocationModel.findById(input.pickup.storeId).lean()
    : null;
  if (input.pickup && !pickupStore) {
    throw new ApiError(404, 'STORE_NOT_FOUND', 'Pickup store not found');
  }

  let addressSnapshot: {
    name: string;
    phone: string;
    line1: string;
    line2?: string;
    city: string;
    state: string;
    pincode: string;
  };
  if (pickupStore) {
    const user = await UserModel.findById(userId).lean();
    addressSnapshot = {
      name: user?.name ?? 'Customer',
      phone: user?.mobile ?? pickupStore.phone ?? '0000000000',
      line1: pickupStore.address,
      city: pickupStore.city,
      state: pickupStore.state,
      pincode: pickupStore.pincode,
    };
  } else {
    const address = await AddressModel.findOne({ _id: input.addressId, userId });
    if (!address) throw new ApiError(404, 'ADDRESS_NOT_FOUND', 'Delivery address not found');
    addressSnapshot = {
      name: address.name,
      phone: address.phone,
      line1: address.line1,
      ...(address.line2 ? { line2: address.line2 } : {}),
      city: address.city,
      state: address.state,
      pincode: address.pincode,
    };
  }

  const owner = `user:${userId}`;
  const cart = await getOrCreateCart(owner);
  const lines = await resolveLines(cart);
  if (lines.length === 0) throw new ApiError(400, 'CART_EMPTY', 'Your cart is empty');
  for (const l of lines) {
    if (!l.inStock) throw new ApiError(409, 'OUT_OF_STOCK', `${l.title} is out of stock`);
  }
  // Pickup must be fulfillable from that store's own shelf stock.
  if (pickupStore) await assertStoreStock(String(pickupStore._id), lines);

  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  const code = input.couponCode ?? cart.couponCode ?? undefined;
  const couponDoc = code ? await validateCoupon(code, subtotal, userId) : null;

  // Optional trade-in credit.
  const buyback = input.buybackRequestId
    ? await getApplicableBuyback(userId, input.buybackRequestId)
    : null;

  const totals = computeTotals({
    subtotal,
    coupon: couponDoc ? couponToLike(couponDoc) : null,
    deliveryState: addressSnapshot.state,
    buybackAdjustment: buyback?.amount ?? 0,
  });

  const order = await OrderModel.create({
    orderNo: genOrderNo(),
    userId,
    items: lines.map((l) => ({
      sku: l.sku,
      productSlug: l.productSlug,
      title: l.title,
      brand: l.brand,
      color: l.color,
      ramGb: l.ramGb,
      storageGb: l.storageGb,
      unitPrice: l.unitPrice,
      qty: l.qty,
      lineTotal: l.lineTotal,
    })),
    address: addressSnapshot,
    fulfilment: pickupStore
      ? {
          mode: 'pickup',
          storeId: pickupStore._id,
          storeName: pickupStore.name,
          slot: input.pickup!.slot,
        }
      : { mode: 'delivery' },
    totals,
    paymentMethod: input.paymentMethod,
    paymentStatus: 'pending',
    status: 'created',
    timeline: [{ status: 'created', at: new Date() }],
    ...(buyback ? { buybackRequestId: buyback.request._id } : {}),
  });

  // Reserve the trade-in against this order (marks it adjusted).
  if (buyback) await markBuybackAdjusted(buyback.request, String(order._id));

  if (input.paymentMethod === 'cod') {
    order.status = 'confirmed';
    order.timeline.push({ status: 'confirmed', at: new Date() });
    await order.save();
    if (couponDoc) await redeemCoupon(couponDoc, userId);
    await fulfil(order, userId);
    return { order };
  }

  // Razorpay: create the gateway order; fulfilment waits for the verified webhook.
  const rp = await createRazorpayOrder(totals.total, order.orderNo);
  order.razorpayOrderId = rp.id;
  await order.save();
  return {
    order,
    razorpay: { keyId: publicKeyId(), orderId: rp.id, amount: totals.total, currency: 'INR' },
  };
}

/** Webhook-verified fulfilment. Idempotent. Returns null if the order is unknown. */
export async function markOrderPaidByRazorpayOrderId(
  razorpayOrderId: string,
  paymentId?: string,
  signature?: string,
): Promise<OrderDoc | null> {
  const order = await OrderModel.findOne({ razorpayOrderId });
  if (!order) return null;
  if (order.paymentStatus === 'paid') return order; // already fulfilled

  order.paymentStatus = 'paid';
  order.paidAt = new Date();
  if (paymentId) order.razorpayPaymentId = paymentId;
  if (signature) order.razorpaySignature = signature;
  order.status = 'confirmed';
  order.timeline.push({ status: 'confirmed', at: new Date() });
  await order.save();

  if (order.totals.couponCode) {
    const coupon = await CouponModel.findOne({ code: order.totals.couponCode });
    if (coupon) await redeemCoupon(coupon, String(order.userId));
  }
  await fulfil(order, String(order.userId));
  return order;
}

export async function listOrders(userId: string): Promise<OrderDoc[]> {
  return OrderModel.find({ userId }).sort({ createdAt: -1 });
}

export async function getOrder(userId: string, id: string): Promise<OrderDoc> {
  const order = await OrderModel.findOne({ _id: id, userId });
  if (!order) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order not found');
  return order;
}

interface ToDtoExtras {
  razorpay?: RazorpayHandoff;
  customer?: { id: string; name?: string; mobile?: string };
}

export function toOrderDto(order: OrderDoc, extras: ToDtoExtras = {}): OrderDto {
  const { razorpay, customer } = extras;
  const a = order.address;
  const address: AddressDto = {
    id: '',
    name: a.name,
    phone: a.phone,
    line1: a.line1,
    city: a.city,
    state: a.state,
    pincode: a.pincode,
    isDefault: false,
    ...(a.line2 ? { line2: a.line2 } : {}),
  };
  const t = order.totals;
  return {
    id: String(order._id),
    orderNo: order.orderNo,
    status: order.status as OrderStatus,
    paymentMethod: order.paymentMethod as PaymentMethod,
    paymentStatus: order.paymentStatus as PaymentStatus,
    items: order.items.map((it) => ({
      sku: it.sku,
      productSlug: it.productSlug,
      title: it.title,
      brand: it.brand,
      color: it.color,
      ramGb: it.ramGb,
      storageGb: it.storageGb,
      unitPrice: it.unitPrice,
      qty: it.qty,
      lineTotal: it.lineTotal,
    })),
    address,
    fulfilment: {
      mode: (order.fulfilment?.mode ?? 'delivery') as 'delivery' | 'pickup',
      ...(order.fulfilment?.storeId ? { storeId: String(order.fulfilment.storeId) } : {}),
      ...(order.fulfilment?.storeName ? { storeName: order.fulfilment.storeName } : {}),
      ...(order.fulfilment?.slot ? { slot: order.fulfilment.slot } : {}),
    },
    totals: {
      subtotal: t.subtotal,
      discount: t.discount ?? 0,
      shipping: t.shipping ?? 0,
      buybackAdjustment: t.buybackAdjustment ?? 0,
      total: t.total,
      taxableValue: t.taxableValue,
      gst: t.gst,
      cgst: t.cgst ?? 0,
      sgst: t.sgst ?? 0,
      igst: t.igst ?? 0,
      gstRate: t.gstRate,
      ...(t.couponCode ? { couponCode: t.couponCode } : {}),
    },
    timeline: order.timeline.map((e) => ({
      status: e.status as OrderStatus,
      at: (e.at ?? new Date()).toISOString(),
    })),
    createdAt: (order.createdAt ?? new Date()).toISOString(),
    ...(order.invoicePath ? { invoiceUrl: `/api/orders/${String(order._id)}/invoice` } : {}),
    ...(razorpay ? { razorpay } : {}),
    ...(order.refundStatus && order.refundStatus !== 'none'
      ? {
          refund: {
            status: order.refundStatus as 'partial' | 'full',
            amount: order.refundAmount ?? 0,
            ...(order.refundReason ? { reason: order.refundReason } : {}),
            ...(order.refundedAt ? { refundedAt: order.refundedAt.toISOString() } : {}),
          },
        }
      : {}),
    ...(customer ? { customer } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* Admin order management                                             */
/* ------------------------------------------------------------------ */

/** Paginated, filterable order list for the ops console (all users). */
export async function adminListOrders(query: AdminOrderQuery): Promise<Paginated<OrderDto>> {
  const filter: Record<string, unknown> = {};
  if (query.status) filter.status = query.status;
  if (query.paymentStatus) filter.paymentStatus = query.paymentStatus;
  if (query.method) filter.paymentMethod = query.method;
  if (query.q) filter.orderNo = new RegExp(query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

  const [orders, total] = await Promise.all([
    OrderModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(pageSkip(query.page, query.limit))
      .limit(query.limit),
    OrderModel.countDocuments(filter),
  ]);

  // Attach customer snapshots for the listing.
  const userIds = [...new Set(orders.map((o) => String(o.userId)))];
  const users = await UserModel.find({ _id: { $in: userIds } })
    .select('name mobile')
    .lean();
  const byId = new Map(users.map((u) => [String(u._id), u]));

  return {
    data: orders.map((o) => {
      const u = byId.get(String(o.userId));
      return toOrderDto(o, {
        customer: {
          id: String(o.userId),
          ...(u?.name ? { name: u.name } : {}),
          ...(u?.mobile ? { mobile: u.mobile } : {}),
        },
      });
    }),
    meta: buildPaginationMeta({ page: query.page, limit: query.limit, total }),
  };
}

async function adminFindOrder(id: string): Promise<OrderDoc> {
  const order = await OrderModel.findById(id);
  if (!order) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order not found');
  return order;
}

export async function adminGetOrder(id: string): Promise<OrderDto> {
  const order = await adminFindOrder(id);
  const u = await UserModel.findById(order.userId).select('name mobile').lean();
  return toOrderDto(order, {
    customer: {
      id: String(order.userId),
      ...(u?.name ? { name: u.name } : {}),
      ...(u?.mobile ? { mobile: u.mobile } : {}),
    },
  });
}

const STATUS_ORDER: OrderStatus[] = [
  'created',
  'confirmed',
  'packed',
  'shipped',
  'delivered',
];

/** Advance/adjust an order's fulfilment status (with a timeline entry). */
export async function adminUpdateStatus(id: string, status: OrderStatus): Promise<OrderDto> {
  const order = await adminFindOrder(id);
  // Guard: no changes once cancelled; forbid moving backwards through fulfilment.
  if (order.status === 'cancelled' && status !== 'cancelled') {
    throw new ApiError(409, 'ORDER_CANCELLED', 'Cancelled orders cannot change status');
  }
  const fromIdx = STATUS_ORDER.indexOf(order.status as OrderStatus);
  const toIdx = STATUS_ORDER.indexOf(status);
  if (fromIdx >= 0 && toIdx >= 0 && toIdx < fromIdx) {
    throw new ApiError(409, 'INVALID_TRANSITION', `Cannot move from ${order.status} back to ${status}`);
  }
  order.status = status;
  order.timeline.push({ status, at: new Date() });
  // COD settles at the doorstep: delivery implies the cash was collected.
  if (status === 'delivered' && order.paymentMethod === 'cod' && order.paymentStatus === 'pending') {
    order.paymentStatus = 'paid';
    order.paidAt = new Date();
  }
  await order.save();
  return toOrderDto(order);
}

/** Mark a COD order as paid once cash is collected. Online orders are settled by
 * the Razorpay webhook, not here. */
export async function adminMarkPaid(id: string): Promise<OrderDto> {
  const order = await adminFindOrder(id);
  if (order.paymentMethod !== 'cod') {
    throw new ApiError(409, 'NOT_COD', 'Only COD orders are marked paid manually; online orders settle via webhook');
  }
  if (order.paymentStatus === 'refunded') {
    throw new ApiError(409, 'ALREADY_REFUNDED', 'This order was refunded');
  }
  order.paymentStatus = 'paid';
  order.paidAt = new Date();
  await order.save();
  const rupees = Math.round(order.totals.total / 100);
  void notifyUserEmail(
    String(order.userId),
    `Payment received — order ${order.orderNo}`,
    `Hi,\n\nWe've received your Cash-on-Delivery payment of ₹${rupees} for order ${order.orderNo}.\n\nThank you for shopping with Mobile Planet.\n\nView your order: /order/${String(order._id)}\n\n— Mobile Planet`,
  );
  return toOrderDto(order);
}

/** Refund an order: Razorpay refund API for online, manual credit for COD. */
export async function refundOrder(id: string, input: RefundInput): Promise<OrderDto> {
  const order = await adminFindOrder(id);
  if (order.refundStatus === 'full') {
    throw new ApiError(409, 'ALREADY_REFUNDED', 'This order is already fully refunded');
  }
  // COD included: money that was never collected cannot be refunded.
  if (order.paymentStatus !== 'paid') {
    throw new ApiError(409, 'NOT_REFUNDABLE', 'Only paid orders can be refunded');
  }

  const alreadyRefunded = order.refundAmount ?? 0;
  const maxRefundable = order.totals.total - alreadyRefunded;
  const amount = input.amount ?? maxRefundable;
  if (amount <= 0 || amount > maxRefundable) {
    throw new ApiError(400, 'INVALID_REFUND_AMOUNT', 'Refund amount exceeds refundable balance');
  }

  // Online orders go through Razorpay; COD refunds are recorded manually.
  let refundId = `manual_${crypto.randomBytes(6).toString('hex')}`;
  if (order.paymentMethod === 'razorpay') {
    const refund = await refundPayment(order.razorpayPaymentId ?? undefined, amount);
    refundId = refund.id;
  }

  const totalRefunded = alreadyRefunded + amount;
  order.refundAmount = totalRefunded;
  order.refundId = refundId;
  order.refundedAt = new Date();
  if (input.reason) order.refundReason = input.reason;
  order.refundStatus = totalRefunded >= order.totals.total ? 'full' : 'partial';
  if (order.refundStatus === 'full') order.paymentStatus = 'refunded';
  await order.save();
  return toOrderDto(order);
}
