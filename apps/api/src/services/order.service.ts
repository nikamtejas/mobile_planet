import crypto from 'node:crypto';
import type {
  AddressDto,
  AdminOrderQuery,
  AdminRefundListDto,
  AdminRefundQuery,
  CarrierCode,
  CreateOrderInput,
  OrderDto,
  OrderStatus,
  Paginated,
  PaymentMethod,
  PaymentStatus,
  RazorpayHandoff,
  RefundDestinationInput,
  RefundGateway,
  RefundInput,
  RefundPayoutMode,
  RefundQueueSummaryDto,
  RefundRecordStatus,
  ReturnDecision,
  ReturnMethod,
  ReturnPickupStatus,
  ReturnPickupUpdate,
  ReturnRequestInput,
  ReturnStatus,
  ReturnType_,
  ShipmentStatus,
  ShipmentUpdate,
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
import {
  createPayout,
  createRazorpayOrder,
  fetchPayout,
  fetchRefund,
  publicKeyId,
  refundPayment,
} from './razorpay.service';
import { generateInvoice } from './invoice.service';
import { cancelWaybill, trackShipment as trackBluedart } from './bluedart.service';
import {
  notifyOrderConfirmed,
  notifyOrderDelivered,
  notifyOrderShipped,
  notifyUserEmail,
} from './notification.service';
import { getApplicableBuyback, markBuybackAdjusted } from './buyback.service';
import { getReturnWindowDays } from './settings.service';
import { addStaffMessageForUser, addUserMessage } from './support.service';
import { assertStoreStock, consumeStoreStock } from './store.service';
import { StoreLocationModel } from '../models/store-location.model';
import { getCarrier } from './carrier.service';
import { checkServiceability } from './serviceability.service';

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

  // Delivery promise ("Arriving by …"): courier ETA for the destination
  // pincode plus a day of warehouse processing. Pickup orders have a slot.
  const promisedAt = pickupStore
    ? undefined
    : new Date(
        Date.now() +
          (checkServiceability(addressSnapshot.pincode).etaDays + 1) * 24 * 60 * 60 * 1000,
      );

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
    ...(promisedAt ? { promisedAt } : {}),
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
  // Read-only listing (toOrderDto only reads fields, never .save()s) — lean
  // skips Mongoose document hydration, which matters here since Order nests
  // items/timeline/shipment/refunds arrays.
  return OrderModel.find({ userId })
    .sort({ createdAt: -1 })
    .lean() as unknown as Promise<OrderDoc[]>;
}

export async function getOrder(userId: string, id: string): Promise<OrderDoc> {
  const order = await OrderModel.findOne({ _id: id, userId });
  if (!order) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order not found');
  return order;
}

/** Customer: request a return on a delivered, paid order (within the
 *  admin-configured window). 'refund' = money back; 'exchange' = "Return &
 *  Buy" store credit. */
export async function requestReturn(
  userId: string,
  id: string,
  input: ReturnRequestInput,
): Promise<OrderDto> {
  const order = await OrderModel.findOne({ _id: id, userId });
  if (!order) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order not found');
  if (order.returnRequest) {
    throw new ApiError(409, 'RETURN_EXISTS', 'A return has already been requested for this order');
  }
  if (order.status !== 'delivered' || order.paymentStatus !== 'paid') {
    throw new ApiError(409, 'NOT_RETURNABLE', 'Only delivered, paid orders can be returned');
  }
  const windowDays = await getReturnWindowDays();
  const deliveredAt = [...order.timeline].reverse().find((e) => e.status === 'delivered')?.at;
  if (deliveredAt && Date.now() - deliveredAt.getTime() > windowDays * 24 * 60 * 60 * 1000) {
    throw new ApiError(
      409,
      'RETURN_WINDOW_CLOSED',
      `This order was delivered more than ${windowDays} days ago — the return window has closed`,
    );
  }

  // Drop-off returns are anchored to a real store + appointment slot (any
  // store accepts returns — no stock check needed, unlike pickup orders).
  const dropStore =
    input.method === 'dropoff' ? await StoreLocationModel.findById(input.storeId).lean() : null;
  if (input.method === 'dropoff' && !dropStore) {
    throw new ApiError(404, 'STORE_NOT_FOUND', 'Drop-off store not found');
  }

  order.returnRequest = {
    type: input.type,
    status: 'requested',
    reason: input.reason,
    method: input.method,
    requestedAt: new Date(),
    ...(dropStore
      ? {
          storeId: dropStore._id,
          storeName: dropStore.name,
          ...(input.slot ? { dropSlot: input.slot } : {}),
        }
      : {}),
  };
  await order.save();

  // Mirror the request into the customer's support chat so the follow-up
  // conversation happens where the user already talks to us.
  const label = input.type === 'exchange' ? 'Return & Buy (store credit)' : 'Refund';
  const how = dropStore
    ? `drop-off at ${dropStore.name}${input.slot ? `, ${input.slot}` : ''}`
    : 'courier pickup';
  await addUserMessage(
    userId,
    `Return request — order ${order.orderNo} (${label}, ${how}): ${input.reason}`,
  );
  return toOrderDto(order);
}

/** Customer: save where a COD refund should be paid out (UPI ID or bank
 *  account). Allowed while a refund-type return is in flight or a manual/
 *  RazorpayX payout is still pending — the details are picked up when the
 *  refund is initiated (return received / order cancelled). */
export async function submitRefundDestination(
  userId: string,
  id: string,
  input: RefundDestinationInput,
): Promise<OrderDto> {
  const order = await OrderModel.findOne({ _id: id, userId });
  if (!order) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order not found');
  if (order.paymentMethod === 'razorpay') {
    throw new ApiError(
      409,
      'REFUND_TO_SOURCE',
      'Online payments are refunded to your original payment method — no details needed',
    );
  }
  // A payout already left for the old destination — changing it now would lie
  // to the customer about where the money went.
  const payoutInFlight = order.refunds.some(
    (r) => r.gateway === 'razorpayx' && (r.status === 'processing' || r.status === 'completed'),
  );
  if (payoutInFlight) {
    throw new ApiError(
      409,
      'PAYOUT_IN_FLIGHT',
      'A payout is already on its way to the details you submitted earlier — contact support to change it',
    );
  }
  const manualPending = order.refunds.some(
    (r) => r.gateway === 'manual' && (r.status === 'initiated' || r.status === 'processing'),
  );
  const rr = order.returnRequest;
  const refundReturnActive =
    rr?.type === 'refund' && ['requested', 'approved', 'received'].includes(rr.status ?? '');
  if (!manualPending && !refundReturnActive) {
    throw new ApiError(
      409,
      'NO_PAYOUT_PENDING',
      'This order has no refund awaiting a UPI/bank payout',
    );
  }

  order.refundDestination =
    input.mode === 'upi'
      ? { mode: 'upi', upiId: input.upiId, submittedAt: new Date() }
      : {
          mode: 'bank',
          accountHolder: input.accountHolder,
          accountNumber: input.accountNumber,
          ifsc: input.ifsc,
          submittedAt: new Date(),
        };
  await order.save();

  // Mirror into the support chat (masked) so ops sees the case move.
  const summary =
    input.mode === 'upi'
      ? `UPI ${input.upiId}`
      : `bank account ••••${input.accountNumber.slice(-4)} (${input.ifsc})`;
  await addUserMessage(
    userId,
    `Refund payout details added for order ${order.orderNo} — ${summary}.`,
  );
  return toOrderDto(order);
}

interface ToDtoExtras {
  razorpay?: RazorpayHandoff;
  customer?: { id: string; name?: string; mobile?: string };
  /** Admin/ops responses carry the full payout account number; customers get it masked. */
  admin?: boolean;
}

export function toOrderDto(order: OrderDoc, extras: ToDtoExtras = {}): OrderDto {
  const { razorpay, customer, admin } = extras;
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
    ...(order.promisedAt ? { promisedAt: order.promisedAt.toISOString() } : {}),
    ...(order.shipment
      ? {
          shipment: {
            carrier: order.shipment.carrier as CarrierCode,
            trackingId: order.shipment.trackingId,
            status: order.shipment.status as ShipmentStatus,
            attempts: order.shipment.attempts ?? 0,
            ...(order.shipment.agentName ? { agentName: order.shipment.agentName } : {}),
            ...(order.shipment.agentPhone ? { agentPhone: order.shipment.agentPhone } : {}),
            ...(order.shipment.lastLocation ? { lastLocation: order.shipment.lastLocation } : {}),
            ...(order.shipment.expectedAt
              ? { expectedAt: order.shipment.expectedAt.toISOString() }
              : {}),
            ...(order.shipment.deliveredAt
              ? { deliveredAt: order.shipment.deliveredAt.toISOString() }
              : {}),
            // The handover OTP goes to the customer only — the agent has to
            // collect it at the door, so admin responses never carry it.
            ...(!admin && order.shipment.otp && order.shipment.status !== 'delivered'
              ? { otp: order.shipment.otp }
              : {}),
            events: order.shipment.events.map((e) => ({
              status: e.status as ShipmentStatus,
              at: (e.at ?? new Date()).toISOString(),
              ...(e.location ? { location: e.location } : {}),
              ...(e.note ? { note: e.note } : {}),
            })),
          },
        }
      : {}),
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
    ...(order.refunds && order.refunds.length > 0
      ? {
          refunds: order.refunds.map((r) => ({
            refundId: r.refundId,
            gateway: r.gateway as RefundGateway,
            amount: r.amount,
            status: r.status as RefundRecordStatus,
            initiatedAt: (r.initiatedAt ?? new Date()).toISOString(),
            ...(r.reason ? { reason: r.reason } : {}),
            ...(r.expectedBy ? { expectedBy: r.expectedBy.toISOString() } : {}),
            ...(r.completedAt ? { completedAt: r.completedAt.toISOString() } : {}),
            ...(r.failReason ? { failReason: r.failReason } : {}),
          })),
        }
      : {}),
    ...(order.refundDestination
      ? {
          refundDestination: {
            mode: order.refundDestination.mode as RefundPayoutMode,
            ...(order.refundDestination.upiId ? { upiId: order.refundDestination.upiId } : {}),
            ...(order.refundDestination.accountHolder
              ? { accountHolder: order.refundDestination.accountHolder }
              : {}),
            ...(order.refundDestination.accountNumber
              ? {
                  accountNumber: admin
                    ? order.refundDestination.accountNumber
                    : `••••${order.refundDestination.accountNumber.slice(-4)}`,
                }
              : {}),
            ...(order.refundDestination.ifsc ? { ifsc: order.refundDestination.ifsc } : {}),
            submittedAt: (order.refundDestination.submittedAt ?? new Date()).toISOString(),
          },
        }
      : {}),
    ...(order.returnRequest
      ? {
          returnRequest: {
            type: order.returnRequest.type as ReturnType_,
            status: order.returnRequest.status as ReturnStatus,
            reason: order.returnRequest.reason,
            method: (order.returnRequest.method ?? 'pickup') as ReturnMethod,
            requestedAt: (order.returnRequest.requestedAt ?? new Date()).toISOString(),
            ...(order.returnRequest.storeId
              ? { storeId: String(order.returnRequest.storeId) }
              : {}),
            ...(order.returnRequest.storeName ? { storeName: order.returnRequest.storeName } : {}),
            ...(order.returnRequest.dropSlot ? { dropSlot: order.returnRequest.dropSlot } : {}),
            ...(order.returnRequest.receivedAt
              ? { receivedAt: order.returnRequest.receivedAt.toISOString() }
              : {}),
            ...(order.returnRequest.resolvedAt
              ? { resolvedAt: order.returnRequest.resolvedAt.toISOString() }
              : {}),
            ...(order.returnRequest.creditCouponCode
              ? { creditCouponCode: order.returnRequest.creditCouponCode }
              : {}),
            ...(order.returnRequest.pickup
              ? {
                  pickup: {
                    carrier: order.returnRequest.pickup.carrier as CarrierCode,
                    trackingId: order.returnRequest.pickup.trackingId,
                    status: order.returnRequest.pickup.status as ReturnPickupStatus,
                    ...(order.returnRequest.pickup.agentName
                      ? { agentName: order.returnRequest.pickup.agentName }
                      : {}),
                    ...(order.returnRequest.pickup.agentPhone
                      ? { agentPhone: order.returnRequest.pickup.agentPhone }
                      : {}),
                    ...(order.returnRequest.pickup.lastLocation
                      ? { lastLocation: order.returnRequest.pickup.lastLocation }
                      : {}),
                    ...(order.returnRequest.pickup.expectedAt
                      ? { expectedAt: order.returnRequest.pickup.expectedAt.toISOString() }
                      : {}),
                    events: order.returnRequest.pickup.events.map((e) => ({
                      status: e.status as ReturnPickupStatus,
                      at: (e.at ?? new Date()).toISOString(),
                      ...(e.location ? { location: e.location } : {}),
                      ...(e.note ? { note: e.note } : {}),
                    })),
                  },
                }
              : {}),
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
    // Read-only listing (toOrderDto only reads fields, never .save()s) — lean
    // skips Mongoose document hydration, which matters here since Order nests
    // items/timeline/shipment/refunds arrays.
    OrderModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(pageSkip(query.page, query.limit))
      .limit(query.limit)
      .lean() as unknown as Promise<OrderDoc[]>,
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
        admin: true,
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
    admin: true,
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
/* ------------------------------------------------------------------ */
/* Forward shipment — the order travelling to the customer            */
/* ------------------------------------------------------------------ */

/** COD settles at the doorstep; delivery closes the order status trail. */
function settleDelivered(order: OrderDoc): void {
  if (order.status !== 'delivered') {
    order.status = 'delivered';
    order.timeline.push({ status: 'delivered', at: new Date() });
  }
  if (order.paymentMethod === 'cod' && order.paymentStatus === 'pending') {
    order.paymentStatus = 'paid';
    order.paidAt = new Date();
  }
}

/** Book the forward shipment the moment a delivery order ships: carrier
 *  booking, live EDD for the destination pincode, and the 4-digit handover
 *  OTP the agent must collect from the customer at the door. */
async function bookShipment(order: OrderDoc): Promise<void> {
  if (order.fulfilment?.mode === 'pickup' || order.shipment) return;
  const a = order.address;
  const booked = await getCarrier().bookDelivery({
    orderNo: order.orderNo,
    address: {
      name: a.name,
      phone: a.phone,
      line1: a.line1,
      ...(a.line2 ? { line2: a.line2 } : {}),
      city: a.city,
      state: a.state,
      pincode: a.pincode,
    },
    etaDays: checkServiceability(a.pincode).etaDays,
    declaredValue: Math.round(order.totals.total / 100),
    codAmount:
      order.paymentMethod === 'cod' && order.paymentStatus === 'pending'
        ? Math.round(order.totals.total / 100)
        : 0,
  });
  order.set('shipment', {
    carrier: booked.carrier,
    trackingId: booked.trackingId,
    status: 'booked',
    expectedAt: booked.expectedAt,
    attempts: 0,
    otp: String(crypto.randomInt(1000, 10000)),
    events: [{ status: 'booked', at: new Date(), note: 'Shipment booked with the carrier' }],
  });
  const userId = String(order.userId);
  await addStaffMessageForUser(
    userId,
    `Delivery update — order ${order.orderNo}: shipped! Track it live on your order page (tracking ${booked.trackingId}) — arriving by ${fmtDay(booked.expectedAt)}. Share the delivery OTP shown there with the agent at handover.`,
  );
  void notifyOrderShipped(order);
}

/** Forward-only movement; 'failed' sits outside the ranking and loops back
 *  into a re-attempt (failed → out_for_delivery → delivered). */
const SHIPMENT_RANK: Record<Exclude<ShipmentStatus, 'failed'>, number> = {
  booked: 0,
  picked_up: 1,
  in_transit: 2,
  out_for_delivery: 3,
  delivered: 4,
};

/** Ops (or, later, a carrier webhook): move the shipment through its
 *  milestones. Handover requires the customer's delivery OTP — the proof the
 *  right person received the box (and, for COD, paid for it). */
export async function updateShipment(
  id: string,
  input: ShipmentUpdate,
  staffId?: string,
): Promise<OrderDto> {
  const order = await adminFindOrder(id);
  const s = order.shipment;
  if (!s) throw new ApiError(409, 'NO_SHIPMENT', 'This order has no booked shipment');
  if (s.status === 'delivered') {
    throw new ApiError(409, 'SHIPMENT_DELIVERED', 'This shipment is already delivered');
  }
  if (order.status === 'cancelled') {
    throw new ApiError(409, 'ORDER_CANCELLED', 'Cancelled orders cannot be delivered');
  }

  const to: ShipmentStatus = input.status ?? (s.status as ShipmentStatus);
  if (input.status && input.status !== 'failed' && s.status !== 'failed') {
    const fromRank = SHIPMENT_RANK[s.status as Exclude<ShipmentStatus, 'failed'>];
    if (SHIPMENT_RANK[input.status] < fromRank) {
      throw new ApiError(
        409,
        'INVALID_TRANSITION',
        `Cannot move the shipment from ${s.status} back to ${input.status}`,
      );
    }
  }
  if (to === 'delivered' && input.otp !== s.otp) {
    throw new ApiError(
      409,
      'BAD_DELIVERY_OTP',
      'The delivery OTP does not match — ask the customer for the code on their order page',
    );
  }

  if (input.agentName) s.agentName = input.agentName;
  if (input.agentPhone) s.agentPhone = input.agentPhone;
  if (input.location) s.lastLocation = input.location;
  if (input.expectedAt) s.expectedAt = new Date(input.expectedAt);
  s.status = to;
  if (to === 'failed') s.attempts = (s.attempts ?? 0) + 1;
  s.events.push({
    status: to,
    at: new Date(),
    ...(input.location ? { location: input.location } : {}),
    ...(input.note ? { note: input.note } : {}),
  });
  if (to === 'delivered') {
    s.deliveredAt = new Date();
    settleDelivered(order);
  }
  await order.save();

  // Customer nudges on the milestones that matter.
  const userId = String(order.userId);
  if (input.status === 'out_for_delivery') {
    await addStaffMessageForUser(
      userId,
      `Delivery update — order ${order.orderNo}: ${s.agentName ?? 'our delivery agent'}${s.agentPhone ? ` (${s.agentPhone})` : ''} is out for delivery${s.lastLocation ? ` near ${s.lastLocation}` : ''}. Please keep your delivery OTP handy${order.paymentMethod === 'cod' && order.paymentStatus === 'pending' ? ` and the COD amount of ₹${Math.round(order.totals.total / 100)} ready` : ''}.`,
      staffId,
    );
  } else if (input.status === 'delivered') {
    await addStaffMessageForUser(
      userId,
      `Delivery update — order ${order.orderNo}: delivered. Thanks for shopping with Mobile Planet — your GST invoice is on the order page.`,
      staffId,
    );
    void notifyOrderDelivered(order);
  } else if (input.status === 'failed') {
    await addStaffMessageForUser(
      userId,
      `Delivery update — order ${order.orderNo}: the delivery attempt did not go through${input.note ? ` (${input.note})` : ''}. We will re-attempt on the next working day — no action needed from you.`,
      staffId,
    );
  }
  return toOrderDto(order, { admin: true });
}

/** Map a Blue Dart scan description onto our shipment milestones. */
function bdScanToStatus(description: string): ShipmentStatus {
  const d = description.toLowerCase();
  if (/undelivered|not delivered|attempt|refused|address.*(wrong|incomplete)/.test(d)) return 'failed';
  if (/delivered/.test(d)) return 'delivered';
  if (/out for delivery/.test(d)) return 'out_for_delivery';
  if (/pick(ed)?[ -]?up|picked/.test(d)) return 'picked_up';
  return 'in_transit';
}

/** Pull live tracking from Blue Dart and mirror new scans onto the order's
 *  shipment trail (events, status, EDD) — the ops "Sync from Blue Dart" button. */
export async function syncShipmentTracking(id: string): Promise<OrderDto> {
  const order = await adminFindOrder(id);
  const s = order.shipment;
  if (!s) throw new ApiError(409, 'NO_SHIPMENT', 'This order has no booked shipment');
  if (s.carrier !== 'bluedart') {
    throw new ApiError(409, 'NOT_CARRIER_TRACKED', 'Only Blue Dart shipments can be synced');
  }

  const tracking = await trackBluedart(s.trackingId);
  const seen = new Set(s.events.map((e) => `${e.note ?? ''}|${e.location ?? ''}`));
  let highest = SHIPMENT_RANK[s.status as Exclude<ShipmentStatus, 'failed'>] ?? 0;

  for (const scan of tracking.scans) {
    const key = `${scan.description}|${scan.location ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const mapped = bdScanToStatus(scan.description);
    s.events.push({
      status: mapped,
      at: scan.at ?? new Date(),
      ...(scan.location ? { location: scan.location } : {}),
      note: scan.description,
    });
    if (scan.location) s.lastLocation = scan.location;
    if (mapped === 'failed') s.attempts = (s.attempts ?? 0) + 1;
    const rank = SHIPMENT_RANK[mapped as Exclude<ShipmentStatus, 'failed'>];
    if (rank !== undefined && rank > highest) {
      highest = rank;
      s.status = mapped;
    }
  }

  if (tracking.expectedAt) s.expectedAt = tracking.expectedAt;
  if (s.status === 'delivered' && !s.deliveredAt) {
    s.deliveredAt = new Date();
    settleDelivered(order);
  }
  await order.save();
  return toOrderDto(order, { admin: true });
}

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
  // Shipping a delivery order books the forward shipment (tracking + EDD + OTP).
  if (status === 'shipped') await bookShipment(order);
  // Cancelling a Blue Dart shipment also voids the AWB (best-effort — Blue
  // Dart rejects cancellation once the parcel is in-scanned).
  if (
    status === 'cancelled' &&
    order.shipment &&
    order.shipment.carrier === 'bluedart' &&
    order.shipment.status !== 'delivered'
  ) {
    cancelWaybill(order.shipment.trackingId).catch((err) =>
      console.error(`[bluedart] could not cancel AWB ${order.shipment?.trackingId}:`, err),
    );
  }
  // Ops marking delivered from the dropdown is the no-OTP escape hatch — keep
  // the shipment trail consistent with the order status.
  if (status === 'delivered' && order.shipment && order.shipment.status !== 'delivered') {
    order.shipment.status = 'delivered';
    order.shipment.deliveredAt = new Date();
    order.shipment.events.push({
      status: 'delivered',
      at: new Date(),
      note: 'Marked delivered by ops',
    });
  }
  // Cancelling a paid order refunds the balance automatically — money must
  // never strand on a cancelled order. (initiateRefund saves the doc.)
  if (status === 'cancelled' && order.paymentStatus === 'paid' && order.refundStatus !== 'full') {
    const record = await initiateRefund(order, { reason: 'Order cancelled' });
    void notifyUserEmail(
      String(order.userId),
      `Order ${order.orderNo} cancelled — refund initiated`,
      `Hi,\n\nYour order ${order.orderNo} was cancelled and a refund of ₹${Math.round(record.amount / 100)} has been initiated.\n\n${record.gateway === 'razorpay' ? 'It will reach your original payment method within 5–7 working days.' : record.gateway === 'razorpayx' ? 'It is being transferred to your UPI/bank account and should land within 1–2 working days.' : 'Add your UPI ID or bank details on the order page and we will transfer it via Razorpay.'}\n\n— Mobile Planet`,
    );
  } else {
    await order.save();
  }
  return toOrderDto(order, { admin: true });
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
  return toOrderDto(order, { admin: true });
}

/* Refund timelines shown to the customer as "expected by". */
const RAZORPAY_REFUND_DAYS = 7; // gateway credits the source in 5–7 working days
const MANUAL_REFUND_DAYS = 3; // ops arranges the COD bank/UPI payout
const PAYOUT_REFUND_DAYS = 2; // RazorpayX UPI/IMPS payouts land within a day or two

interface RefundRecordLike {
  refundId: string;
  gateway: RefundGateway;
  amount: number;
  status: RefundRecordStatus;
}

/** Start a refund on a loaded order and persist it. Razorpay refunds are
 *  tracked as 'processing' until the gateway reports them processed ("Check
 *  status" in the refunds console); COD payouts stay 'initiated' until ops
 *  confirms the bank/UPI transfer. Keeps the aggregate refund fields in sync. */
async function initiateRefund(order: OrderDoc, input: RefundInput): Promise<RefundRecordLike> {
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

  // Online orders go through Razorpay; COD refunds pay out to the customer's
  // UPI/bank account via RazorpayX when they've submitted the details, and
  // fall back to a manually-settled payout otherwise.
  const gateway: RefundGateway =
    order.paymentMethod === 'razorpay'
      ? 'razorpay'
      : order.refundDestination
        ? 'razorpayx'
        : 'manual';
  let refundId = `manual_${crypto.randomBytes(6).toString('hex')}`;
  if (gateway === 'razorpay') {
    const refund = await refundPayment(order.razorpayPaymentId ?? undefined, amount);
    refundId = refund.id;
  } else if (gateway === 'razorpayx') {
    const payout = await createPayout({
      amountPaise: amount,
      reference: order.orderNo,
      customerName: order.refundDestination?.accountHolder ?? order.address.name,
      customerContact: order.address.phone,
      destination: order.refundDestination!,
    });
    refundId = payout.id;
  }
  const status: RefundRecordStatus = gateway === 'manual' ? 'initiated' : 'processing';

  const now = new Date();
  const days =
    gateway === 'razorpay'
      ? RAZORPAY_REFUND_DAYS
      : gateway === 'razorpayx'
        ? PAYOUT_REFUND_DAYS
        : MANUAL_REFUND_DAYS;
  order.refunds.push({
    refundId,
    gateway,
    amount,
    status,
    ...(input.reason ? { reason: input.reason } : {}),
    initiatedAt: now,
    expectedBy: new Date(now.getTime() + days * 24 * 60 * 60 * 1000),
  });

  const totalRefunded = alreadyRefunded + amount;
  order.refundAmount = totalRefunded;
  order.refundId = refundId;
  order.refundedAt = now;
  if (input.reason) order.refundReason = input.reason;
  order.refundStatus = totalRefunded >= order.totals.total ? 'full' : 'partial';
  if (order.refundStatus === 'full') order.paymentStatus = 'refunded';
  await order.save();
  return { refundId, gateway, amount, status };
}

/** Refund an order (admin "Issue refund"): Razorpay refund API for online,
 *  manually-settled payout for COD. */
export async function refundOrder(id: string, input: RefundInput): Promise<OrderDto> {
  const order = await adminFindOrder(id);
  const record = await initiateRefund(order, input);
  const eta =
    record.gateway === 'razorpay'
      ? 'It will reach your original payment method within 5–7 working days.'
      : record.gateway === 'razorpayx'
        ? 'It is being transferred to your UPI/bank account and should land within 1–2 working days.'
        : 'Add your UPI ID or bank details on the order page and we will transfer it via Razorpay.';
  void notifyUserEmail(
    String(order.userId),
    `Refund initiated — order ${order.orderNo}`,
    `Hi,\n\nA refund of ₹${Math.round(record.amount / 100)} has been initiated for order ${order.orderNo}${input.reason ? ` (${input.reason})` : ''}.\n\n${eta}\n\nTrack it here: /order/${String(order._id)}\n\n— Mobile Planet`,
  );
  return toOrderDto(order, { admin: true });
}

function findRefundRecord(order: OrderDoc, refundId: string) {
  const rec = order.refunds.find((r) => r.refundId === refundId);
  if (!rec) throw new ApiError(404, 'REFUND_NOT_FOUND', 'No refund with that id on this order');
  return rec;
}

/** Ops: confirm a manually-settled (COD bank/UPI) payout actually went out. */
export async function completeManualRefund(orderId: string, refundId: string): Promise<OrderDto> {
  const order = await adminFindOrder(orderId);
  const rec = findRefundRecord(order, refundId);
  if (rec.gateway === 'razorpay' || rec.gateway === 'razorpayx') {
    throw new ApiError(409, 'GATEWAY_REFUND', 'Gateway refunds complete via "Check status", not manually');
  }
  if (rec.status === 'completed') {
    throw new ApiError(409, 'ALREADY_COMPLETED', 'This refund is already completed');
  }
  rec.status = 'completed';
  rec.completedAt = new Date();
  await order.save();
  void notifyUserEmail(
    String(order.userId),
    `Refund completed — order ${order.orderNo}`,
    `Hi,\n\nYour refund of ₹${Math.round(rec.amount / 100)} for order ${order.orderNo} has been paid out. It may take a little time to reflect with your bank.\n\n— Mobile Planet`,
  );
  return toOrderDto(order, { admin: true });
}

/** Mirror one in-flight gateway refund/payout against Razorpay. Mutates the
 *  order (no save) and returns whether anything changed. A gateway-reported
 *  failure rolls the refunded amount back so the refund can be retried. */
async function syncGatewayRefundRecord(
  order: OrderDoc,
  rec: ReturnType<typeof findRefundRecord>,
): Promise<boolean> {
  if (rec.status === 'completed' || rec.status === 'failed') return false;
  // Payout terminal states beyond 'failed': money bounced back or never left.
  const remote =
    rec.gateway === 'razorpay' ? await fetchRefund(rec.refundId) : await fetchPayout(rec.refundId);
  const remoteFailed =
    remote.status === 'failed' ||
    (rec.gateway === 'razorpayx' && ['reversed', 'cancelled', 'rejected'].includes(remote.status));
  if (remote.status === 'processed') {
    rec.status = 'completed';
    rec.completedAt = new Date();
    const where =
      rec.gateway === 'razorpayx' ? 'in your UPI/bank account' : 'on your original payment method';
    void notifyUserEmail(
      String(order.userId),
      `Refund completed — order ${order.orderNo}`,
      `Hi,\n\nYour refund of ₹${Math.round(rec.amount / 100)} for order ${order.orderNo} has been processed and should now reflect ${where}.\n\n— Mobile Planet`,
    );
    return true;
  }
  if (remoteFailed) {
    rec.status = 'failed';
    rec.failReason = 'The payment gateway reported this refund as failed';
    const totalRefunded = Math.max(0, (order.refundAmount ?? 0) - rec.amount);
    order.refundAmount = totalRefunded;
    order.refundStatus =
      totalRefunded <= 0 ? 'none' : totalRefunded >= order.totals.total ? 'full' : 'partial';
    if (order.paymentStatus === 'refunded' && order.refundStatus !== 'full') {
      order.paymentStatus = 'paid';
    }
    return true;
  }
  // Gateway 'pending' → still processing; nothing changes.
  return false;
}

/** Ops: ask Razorpay where a refund stands ("Check status") and mirror the
 *  answer. */
export async function syncRefundStatus(orderId: string, refundId: string): Promise<OrderDto> {
  const order = await adminFindOrder(orderId);
  const rec = findRefundRecord(order, refundId);
  if (rec.gateway !== 'razorpay' && rec.gateway !== 'razorpayx') {
    throw new ApiError(409, 'NOT_GATEWAY_REFUND', 'Only gateway refunds can be checked with Razorpay');
  }
  if (await syncGatewayRefundRecord(order, rec)) await order.save();
  return toOrderDto(order, { admin: true });
}

/** Amazon-style self-progressing refunds: every customer view of the order
 *  quietly reconciles in-flight gateway refunds in the background, so the
 *  tracker completes on its own instead of waiting for ops to click
 *  "Check status". Fire-and-forget — the current response is never delayed. */
export function sweepRefundsInBackground(order: OrderDoc): void {
  const inFlight = order.refunds.filter(
    (r) => (r.gateway === 'razorpay' || r.gateway === 'razorpayx') && r.status === 'processing',
  );
  if (inFlight.length === 0) return;
  void (async () => {
    try {
      let changed = false;
      for (const rec of inFlight) changed = (await syncGatewayRefundRecord(order, rec)) || changed;
      if (changed) await order.save();
    } catch {
      /* transient gateway trouble — the next view retries */
    }
  })();
}

/** Admin: approve/reject a pending return. Approval only clears the item to
 *  travel back (courier pickup or store drop-off); money/credit is issued when
 *  ops marks it received — the marketplace "refund after we get the item back"
 *  flow. */
export async function decideReturn(
  id: string,
  decision: ReturnDecision,
  staffId?: string,
): Promise<OrderDto> {
  const order = await adminFindOrder(id);
  const rr = order.returnRequest;
  if (!rr || rr.status !== 'requested') {
    throw new ApiError(409, 'NO_PENDING_RETURN', 'This order has no pending return request');
  }
  const userId = String(order.userId);
  const note = decision.note ? ` — ${decision.note}` : '';

  if (decision.action === 'reject') {
    rr.status = 'rejected';
    rr.resolvedAt = new Date();
    await order.save();
    await addStaffMessageForUser(
      userId,
      `Return update — order ${order.orderNo}: request declined${note}.`,
      staffId,
    );
    return toOrderDto(order, { admin: true });
  }

  rr.status = 'approved';
  rr.resolvedAt = new Date();

  // Pickup returns: book the reverse pickup with the carrier right away, so
  // the customer immediately sees a tracking id and an expected date.
  let how: string;
  if (rr.method === 'pickup') {
    const a = order.address;
    const booked = await getCarrier().schedulePickup({
      orderNo: order.orderNo,
      address: {
        name: a.name,
        phone: a.phone,
        line1: a.line1,
        ...(a.line2 ? { line2: a.line2 } : {}),
        city: a.city,
        state: a.state,
        pincode: a.pincode,
      },
    });
    // set() lets mongoose cast the plain object (incl. events) into subdocs.
    order.set('returnRequest.pickup', {
      carrier: booked.carrier,
      trackingId: booked.trackingId,
      status: 'scheduled',
      expectedAt: booked.expectedAt,
      events: [{ status: 'scheduled', at: new Date(), note: 'Reverse pickup booked' }],
    });
    how = `Keep the device, box and accessories ready — our pickup agent is expected by ${fmtDay(booked.expectedAt)} (tracking ${booked.trackingId}).`;
  } else {
    how = `Drop off the device at ${rr.storeName ?? 'the selected store'}${rr.dropSlot ? ` (${rr.dropSlot})` : ''} — carry the order number and a valid ID.`;
  }
  await order.save();

  const what = rr.type === 'exchange' ? 'store credit' : 'refund';
  // COD refunds pay out via Razorpay to the customer's UPI/bank — ask for the
  // details now so the money can leave the moment the device passes inspection.
  const payoutNudge =
    rr.type === 'refund' && order.paymentMethod === 'cod' && !order.refundDestination
      ? ` Please add your UPI ID or bank account details on the order page (/order/${String(order._id)}) so we can transfer your refund.`
      : '';
  await addStaffMessageForUser(
    userId,
    `Return update — order ${order.orderNo}: approved${note}. ${how} Your ${what} is issued right after a quick inspection once we receive the device.${payoutNudge}`,
    staffId,
  );
  return toOrderDto(order, { admin: true });
}

const fmtDay = (d: Date): string =>
  d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

/** Ops (or, later, a carrier webhook): move a booked return pickup through its
 *  milestones and/or update agent details. Every call appends a tracking event
 *  so the customer sees the same trail an Amazon pickup shows. */
export async function updateReturnPickup(
  id: string,
  input: ReturnPickupUpdate,
  staffId?: string,
): Promise<OrderDto> {
  const order = await adminFindOrder(id);
  const rr = order.returnRequest;
  const p = rr?.pickup;
  if (!rr || !p) {
    throw new ApiError(409, 'NO_PICKUP', 'This order has no booked return pickup');
  }
  if (p.status === 'picked_up' || rr.status === 'received' || rr.status === 'rejected') {
    throw new ApiError(409, 'PICKUP_CLOSED', 'This pickup is already completed');
  }

  if (input.agentName) p.agentName = input.agentName;
  if (input.agentPhone) p.agentPhone = input.agentPhone;
  if (input.location) p.lastLocation = input.location;
  if (input.expectedAt) p.expectedAt = new Date(input.expectedAt);
  const status: ReturnPickupStatus = input.status ?? (p.status as ReturnPickupStatus);
  p.status = status;
  p.events.push({
    status,
    at: new Date(),
    ...(input.location ? { location: input.location } : {}),
    ...(input.note ? { note: input.note } : {}),
  });
  await order.save();

  // Nudge the customer on the milestones that matter.
  const userId = String(order.userId);
  if (input.status === 'agent_assigned' && p.agentName) {
    await addStaffMessageForUser(
      userId,
      `Pickup update — order ${order.orderNo}: ${p.agentName}${p.agentPhone ? ` (${p.agentPhone})` : ''} will collect your device${p.expectedAt ? `, expected by ${fmtDay(p.expectedAt)}` : ''}.`,
      staffId,
    );
  } else if (input.status === 'out_for_pickup') {
    await addStaffMessageForUser(
      userId,
      `Pickup update — order ${order.orderNo}: ${p.agentName ?? 'our pickup agent'} is out for pickup${p.lastLocation ? ` near ${p.lastLocation}` : ''} — please keep the device ready.`,
      staffId,
    );
  } else if (input.status === 'picked_up') {
    await addStaffMessageForUser(
      userId,
      `Pickup update — order ${order.orderNo}: your device was collected. It now goes through a quick inspection, after which your ${rr.type === 'exchange' ? 'store credit' : 'refund'} is issued.`,
      staffId,
    );
  } else if (input.status === 'failed') {
    await addStaffMessageForUser(
      userId,
      `Pickup update — order ${order.orderNo}: the pickup attempt did not go through${input.note ? ` (${input.note})` : ''}. We are rescheduling it — no action needed from you.`,
      staffId,
    );
  }
  return toOrderDto(order, { admin: true });
}

/** Ops: the returned item arrived (store drop-off or courier return) and passed
 *  inspection. Refund-type returns start the money-back refund; exchange-type
 *  returns issue the single-use store-credit coupon (Return & Buy). */
export async function receiveReturn(id: string, staffId?: string): Promise<OrderDto> {
  const order = await adminFindOrder(id);
  const rr = order.returnRequest;
  if (!rr || rr.status !== 'approved') {
    throw new ApiError(409, 'RETURN_NOT_APPROVED', 'This order has no approved return awaiting receipt');
  }
  rr.status = 'received';
  rr.receivedAt = new Date();
  const userId = String(order.userId);

  if (rr.type === 'refund') {
    // initiateRefund saves the order, persisting the received status with it.
    const record = await initiateRefund(order, { reason: `Return received: ${rr.reason}` });
    const eta =
      record.gateway === 'razorpay'
        ? '5–7 working days to your original payment method'
        : record.gateway === 'razorpayx'
          ? '1–2 working days to your UPI/bank account'
          : 'a few days — add your UPI ID or bank details on the order page so we can transfer it';
    await addStaffMessageForUser(
      userId,
      `Return update — order ${order.orderNo}: item received and inspected. Your refund of ₹${Math.round(record.amount / 100)} has been initiated — expect it within ${eta}.`,
      staffId,
    );
    return toOrderDto(order, { admin: true });
  }

  // Exchange ("Return & Buy"): store credit for the amount actually paid,
  // issued as a single-use flat coupon usable at checkout.
  const credit = order.totals.total - (order.refundAmount ?? 0);
  const code = `RB-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  await CouponModel.create({
    code,
    type: 'flat',
    value: credit,
    minCartAmount: 0,
    usageLimit: 1,
    perUserLimit: 1,
    active: true,
    expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
  });
  rr.creditCouponCode = code;
  // Close the money trail on the original order — the paid amount now lives
  // in the credit coupon, so the order leaves revenue like a full refund.
  const now = new Date();
  order.refunds.push({
    refundId: `credit_${code}`,
    gateway: 'store_credit',
    amount: credit,
    status: 'completed',
    reason: 'Return & Buy store credit issued',
    initiatedAt: now,
    completedAt: now,
  });
  order.refundStatus = 'full';
  order.refundAmount = order.totals.total;
  order.refundId = `credit_${code}`;
  order.refundReason = 'Return & Buy store credit issued';
  order.refundedAt = now;
  order.paymentStatus = 'refunded';
  await order.save();
  await addStaffMessageForUser(
    userId,
    `Return update — order ${order.orderNo}: item received. Your store credit code is ${code} (worth ₹${Math.round(credit / 100)}, valid for 90 days). Apply it as a coupon at checkout on your next phone.`,
    staffId,
  );
  return toOrderDto(order, { admin: true });
}

/** Everything money-back in one queue for the ops console: pending return
 *  decisions, items travelling back, refunds in flight, settled and failed. */
export async function adminListRefunds(query: AdminRefundQuery): Promise<AdminRefundListDto> {
  const stageFilter: Record<string, Record<string, unknown>> = {
    requested: { 'returnRequest.status': 'requested' },
    awaiting_item: { 'returnRequest.status': 'approved' },
    processing: { refunds: { $elemMatch: { status: { $in: ['initiated', 'processing'] } } } },
    completed: { refunds: { $elemMatch: { status: 'completed' } } },
    failed: { refunds: { $elemMatch: { status: 'failed' } } },
  };
  const filter: Record<string, unknown> = query.stage
    ? { ...stageFilter[query.stage] }
    : { $or: [{ returnRequest: { $exists: true } }, { 'refunds.0': { $exists: true } }] };
  if (query.q) filter.orderNo = new RegExp(query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

  const [orders, total, summary] = await Promise.all([
    OrderModel.find(filter)
      .sort({ updatedAt: -1 })
      .skip(pageSkip(query.page, query.limit))
      .limit(query.limit),
    OrderModel.countDocuments(filter),
    refundQueueSummary(),
  ]);

  const userIds = [...new Set(orders.map((o) => String(o.userId)))];
  const users = await UserModel.find({ _id: { $in: userIds } })
    .select('name mobile')
    .lean();
  const byId = new Map(users.map((u) => [String(u._id), u]));

  return {
    data: orders.map((o) => {
      const u = byId.get(String(o.userId));
      return toOrderDto(o, {
        admin: true,
        customer: {
          id: String(o.userId),
          ...(u?.name ? { name: u.name } : {}),
          ...(u?.mobile ? { mobile: u.mobile } : {}),
        },
      });
    }),
    meta: buildPaginationMeta({ page: query.page, limit: query.limit, total }),
    summary,
  };
}

async function refundQueueSummary(): Promise<RefundQueueSummaryDto> {
  const [pendingReturns, awaitingItem, byStatus] = await Promise.all([
    OrderModel.countDocuments({ 'returnRequest.status': 'requested' }),
    OrderModel.countDocuments({ 'returnRequest.status': 'approved' }),
    OrderModel.aggregate<{ _id: string; count: number; amount: number }>([
      { $unwind: '$refunds' },
      { $group: { _id: '$refunds.status', count: { $sum: 1 }, amount: { $sum: '$refunds.amount' } } },
    ]),
  ]);
  const get = (s: string) => byStatus.find((r) => r._id === s) ?? { count: 0, amount: 0 };
  const initiated = get('initiated');
  const processing = get('processing');
  const completed = get('completed');
  return {
    pendingReturns,
    awaitingItem,
    inProgress: {
      count: initiated.count + processing.count,
      amount: initiated.amount + processing.amount,
    },
    completed: { count: completed.count, amount: completed.amount },
  };
}
