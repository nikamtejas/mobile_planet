import crypto from 'node:crypto';
import type {
  AddressDto,
  CreateOrderInput,
  OrderDto,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  RazorpayHandoff,
} from '@mobile-planet/types';
import { ApiError } from '../utils/errors';
import { OrderModel, type OrderDoc } from '../models/order.model';
import { AddressModel } from '../models/address.model';
import { UserModel } from '../models/user.model';
import { CouponModel } from '../models/coupon.model';
import { clearCart, getOrCreateCart, resolveLines } from './cart.service';
import { computeTotals } from './pricing.service';
import { couponToLike, redeemCoupon, validateCoupon } from './coupon.service';
import { createRazorpayOrder, publicKeyId } from './razorpay.service';
import { generateInvoice } from './invoice.service';
import { notifyOrderConfirmed } from './notification.service';
import { getApplicableBuyback, markBuybackAdjusted } from './buyback.service';

function genOrderNo(): string {
  return `MP-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

/** Invoice + notifications + cart clear. Runs on COD confirm and on webhook-verified payment. */
async function fulfil(order: OrderDoc, userId: string): Promise<void> {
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
  const address = await AddressModel.findOne({ _id: input.addressId, userId });
  if (!address) throw new ApiError(404, 'ADDRESS_NOT_FOUND', 'Delivery address not found');

  const owner = `user:${userId}`;
  const cart = await getOrCreateCart(owner);
  const lines = await resolveLines(cart);
  if (lines.length === 0) throw new ApiError(400, 'CART_EMPTY', 'Your cart is empty');
  for (const l of lines) {
    if (!l.inStock) throw new ApiError(409, 'OUT_OF_STOCK', `${l.title} is out of stock`);
  }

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
    deliveryState: address.state,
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
    address: {
      name: address.name,
      phone: address.phone,
      line1: address.line1,
      ...(address.line2 ? { line2: address.line2 } : {}),
      city: address.city,
      state: address.state,
      pincode: address.pincode,
    },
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

export function toOrderDto(order: OrderDoc, razorpay?: RazorpayHandoff): OrderDto {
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
  };
}
