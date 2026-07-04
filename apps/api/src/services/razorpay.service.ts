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

/* ------------------------------------------------------------------ */
/* RazorpayX payouts — COD refunds to the customer's UPI/bank account  */
/* ------------------------------------------------------------------ */

/** Where a payout goes (mirrors the order's refundDestination subdoc). */
export interface PayoutDestination {
  mode: 'upi' | 'bank';
  upiId?: string | null;
  accountHolder?: string | null;
  accountNumber?: string | null;
  ifsc?: string | null;
}

export interface RazorpayPayout {
  id: string;
  /** RazorpayX lifecycle: queued | pending | processing | processed | reversed | cancelled | rejected | failed. */
  status: string;
  offline: boolean;
}

export function isPayoutConfigured(): boolean {
  return Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.RAZORPAYX_ACCOUNT_NUMBER);
}

/** The payouts API is not in the razorpay SDK — call REST with basic auth. */
async function payoutPost<T>(path: string, body: unknown): Promise<T> {
  const auth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Basic ${auth}` },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => null)) as
    | (T & { error?: { description?: string } })
    | null;
  if (!res.ok || !json) {
    throw new ApiError(
      502,
      'RAZORPAYX_PAYOUT_FAILED',
      json?.error?.description
        ? `Razorpay payout failed: ${json.error.description}`
        : 'Razorpay payout failed. Please try again.',
    );
  }
  return json;
}

/**
 * Pay a refund out to the customer's UPI ID or bank account via RazorpayX
 * (contact → fund account → payout). Without keys/account number it returns an
 * offline payout so the COD refund flow stays testable locally.
 */
export async function createPayout(input: {
  amountPaise: number;
  reference: string; // order number — shows up in the RazorpayX dashboard
  customerName: string;
  customerContact?: string | undefined;
  destination: PayoutDestination;
}): Promise<RazorpayPayout> {
  if (!isPayoutConfigured()) {
    return {
      id: `pout_test_${crypto.randomBytes(8).toString('hex')}`,
      status: 'processing',
      offline: true,
    };
  }
  const { destination: dest } = input;
  const contact = await payoutPost<{ id: string }>('/contacts', {
    name: input.customerName,
    type: 'customer',
    reference_id: input.reference,
    ...(input.customerContact ? { contact: input.customerContact } : {}),
  });
  const fundAccount = await payoutPost<{ id: string }>(
    '/fund_accounts',
    dest.mode === 'upi'
      ? { contact_id: contact.id, account_type: 'vpa', vpa: { address: dest.upiId } }
      : {
          contact_id: contact.id,
          account_type: 'bank_account',
          bank_account: {
            name: dest.accountHolder,
            ifsc: dest.ifsc,
            account_number: dest.accountNumber,
          },
        },
  );
  // Narration: bank statements allow ≤30 chars, alphanumeric + spaces only.
  const narration = `Refund ${input.reference}`.replace(/[^A-Za-z0-9 ]/g, ' ').slice(0, 30);
  const payout = await payoutPost<{ id: string; status?: string }>('/payouts', {
    account_number: env.RAZORPAYX_ACCOUNT_NUMBER,
    fund_account_id: fundAccount.id,
    amount: input.amountPaise,
    currency: 'INR',
    mode: dest.mode === 'upi' ? 'UPI' : 'IMPS',
    purpose: 'refund',
    queue_if_low_balance: true,
    reference_id: input.reference,
    narration,
  });
  return { id: payout.id, status: payout.status ?? 'processing', offline: false };
}

/**
 * Fetch the current state of a payout ("Check status" for COD refunds).
 * Offline/test payout ids report 'processed' so the tracker completes locally.
 */
export async function fetchPayout(payoutId: string): Promise<RazorpayPayout> {
  if (!isPayoutConfigured() || payoutId.startsWith('pout_test_')) {
    return { id: payoutId, status: 'processed', offline: true };
  }
  const auth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
  const res = await fetch(`https://api.razorpay.com/v1/payouts/${encodeURIComponent(payoutId)}`, {
    headers: { Authorization: `Basic ${auth}` },
  });
  const json = (await res.json().catch(() => null)) as
    | { id: string; status?: string; error?: { description?: string } }
    | null;
  if (!res.ok || !json) {
    throw new ApiError(
      502,
      'RAZORPAYX_PAYOUT_LOOKUP_FAILED',
      json?.error?.description
        ? `Razorpay payout lookup failed: ${json.error.description}`
        : 'Could not reach Razorpay to check the payout.',
    );
  }
  return { id: json.id, status: json.status ?? 'pending', offline: false };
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
