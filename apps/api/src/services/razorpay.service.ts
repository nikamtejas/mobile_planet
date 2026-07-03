import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { env } from '../config/env';
import { ApiError } from '../utils/errors';

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  status: string;
  offline: boolean;
}

let client: Razorpay | null = null;
function getClient(): Razorpay | null {
  if (client) return client;
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) return null;
  client = new Razorpay({ key_id: env.RAZORPAY_KEY_ID, key_secret: env.RAZORPAY_KEY_SECRET });
  return client;
}

export function isRazorpayConfigured(): boolean {
  return Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
}

/** The public key id is safe to send to the browser. */
export function publicKeyId(): string {
  return env.RAZORPAY_KEY_ID ?? '';
}

/**
 * Create a Razorpay order (amount in paise, INR, with a receipt). With real
 * TEST/LIVE keys this hits Razorpay; without keys it returns an offline test
 * order so the order → webhook → fulfilment pipeline stays testable locally.
 */
export async function createRazorpayOrder(
  amountPaise: number,
  receipt: string,
): Promise<RazorpayOrder> {
  const rp = getClient();
  if (!rp) {
    return {
      id: `order_test_${crypto.randomBytes(8).toString('hex')}`,
      amount: amountPaise,
      currency: 'INR',
      status: 'created',
      offline: true,
    };
  }
  const order = await rp.orders.create({ amount: amountPaise, currency: 'INR', receipt });
  return {
    id: order.id,
    amount: Number(order.amount),
    currency: order.currency,
    status: order.status,
    offline: false,
  };
}

export interface RazorpayRefund {
  id: string;
  amount: number;
  status: string;
  offline: boolean;
}

/**
 * Issue a refund against a captured payment (amount in paise; omit for full).
 * Without keys (or for a test/offline payment id) returns an offline refund so
 * the admin refund flow stays testable locally.
 */
export async function refundPayment(
  paymentId: string | undefined,
  amountPaise?: number,
): Promise<RazorpayRefund> {
  const rp = getClient();
  if (!rp || !paymentId || paymentId.startsWith('pay_test_') || paymentId.startsWith('offline')) {
    return {
      id: `rfnd_test_${crypto.randomBytes(8).toString('hex')}`,
      amount: amountPaise ?? 0,
      status: 'processed',
      offline: true,
    };
  }
  try {
    const refund = await rp.payments.refund(paymentId, {
      ...(amountPaise ? { amount: amountPaise } : {}),
    });
    return {
      id: refund.id,
      amount: Number(refund.amount ?? amountPaise ?? 0),
      status: refund.status ?? 'processed',
      offline: false,
    };
  } catch (e) {
    // The Razorpay SDK rejects with a plain object, not an Error — surface the
    // gateway's description instead of a generic 500.
    const desc = (e as { error?: { description?: string } } | null)?.error?.description;
    throw new ApiError(
      502,
      'RAZORPAY_REFUND_FAILED',
      desc ? `Razorpay refund failed: ${desc}` : 'Razorpay refund failed. Please try again.',
    );
  }
}

export interface RazorpayRefundStatus {
  id: string;
  /** Gateway lifecycle: 'pending' | 'processed' | 'failed'. */
  status: string;
  offline: boolean;
}

/**
 * Fetch the current state of a refund from Razorpay (ops "check refund status").
 * Offline/test refund ids report 'processed' so the tracker flow stays testable
 * without live keys.
 */
export async function fetchRefund(refundId: string): Promise<RazorpayRefundStatus> {
  const rp = getClient();
  if (!rp || refundId.startsWith('rfnd_test_')) {
    return { id: refundId, status: 'processed', offline: true };
  }
  try {
    const refund = await rp.refunds.fetch(refundId);
    return { id: refund.id, status: refund.status ?? 'pending', offline: false };
  } catch (e) {
    const desc = (e as { error?: { description?: string } } | null)?.error?.description;
    throw new ApiError(
      502,
      'RAZORPAY_REFUND_LOOKUP_FAILED',
      desc ? `Razorpay refund lookup failed: ${desc}` : 'Could not reach Razorpay to check the refund.',
    );
  }
}

/** Verify webhook authenticity: HMAC_SHA256(rawBody, WEBHOOK_SECRET) === X-Razorpay-Signature. */
export function verifyWebhookSignature(
  rawBody: Buffer | string,
  signature: string | undefined,
): boolean {
  if (!env.RAZORPAY_WEBHOOK_SECRET || !signature) return false;
  const expected = crypto
    .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false;
  }
}

/** Verify the browser checkout handler signature: HMAC(orderId|paymentId, KEY_SECRET). */
export function verifyPaymentSignature(
  orderId: string,
  paymentId: string,
  signature: string,
): boolean {
  if (!env.RAZORPAY_KEY_SECRET) return false;
  const expected = crypto
    .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false;
  }
}
