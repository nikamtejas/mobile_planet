import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { ApiError } from '../utils/errors';
import { verifyPaymentSignature, verifyWebhookSignature } from '../services/razorpay.service';
import { markOrderPaidByRazorpayOrderId, toOrderDto } from '../services/order.service';

export const paymentRouter = Router();

interface WebhookBody {
  event?: string;
  payload?: {
    payment?: { entity?: { id?: string; order_id?: string } };
    order?: { entity?: { id?: string } };
  };
}

/**
 * POST /api/payments/razorpay/webhook
 * Verifies the X-Razorpay-Signature HMAC over the RAW body BEFORE doing anything.
 * Fulfilment (mark paid + invoice + notify + clear cart) happens ONLY here — never
 * on the client callback alone.
 */
paymentRouter.post('/razorpay/webhook', async (req, res, next) => {
  try {
    const signature = req.header('x-razorpay-signature');
    const raw = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));

    if (!verifyWebhookSignature(raw, signature)) {
      console.warn('[razorpay:webhook] signature verification FAILED — ignoring');
      res.status(400).json({ error: { code: 'INVALID_SIGNATURE', message: 'Bad signature' } });
      return;
    }

    const body = req.body as WebhookBody;
    const orderId =
      body.payload?.payment?.entity?.order_id ?? body.payload?.order?.entity?.id ?? undefined;
    const paymentId = body.payload?.payment?.entity?.id;

    if ((body.event === 'payment.captured' || body.event === 'order.paid') && orderId) {
      const order = await markOrderPaidByRazorpayOrderId(orderId, paymentId, signature);
      console.log(
        `[razorpay:webhook] verified ${body.event} for ${orderId} → ${
          order ? `order ${order.orderNo} marked PAID` : 'no matching order'
        }`,
      );
    } else {
      console.log(`[razorpay:webhook] verified event "${body.event}" (no fulfilment action)`);
    }

    res.json({ received: true });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/payments/razorpay/verify
 * Browser success-handler confirmation: Razorpay hands the checkout an
 * HMAC(order_id|payment_id, KEY_SECRET) after a successful payment; verifying
 * it here has the same trust root as the webhook. This settles the order
 * immediately (and is the only path that works in local dev, where Razorpay
 * cannot reach the webhook). The webhook stays on as the authoritative
 * backstop — fulfilment is idempotent.
 */
paymentRouter.post('/razorpay/verify', requireAuth, async (req, res, next) => {
  try {
    const { razorpayOrderId, razorpayPaymentId, signature } = (req.body ?? {}) as {
      razorpayOrderId?: string;
      razorpayPaymentId?: string;
      signature?: string;
    };
    if (!razorpayOrderId || !razorpayPaymentId || !signature) {
      throw new ApiError(400, 'MISSING_FIELDS', 'razorpayOrderId, razorpayPaymentId and signature are required');
    }
    if (!verifyPaymentSignature(razorpayOrderId, razorpayPaymentId, signature)) {
      throw new ApiError(400, 'INVALID_SIGNATURE', 'Payment signature verification failed');
    }
    const order = await markOrderPaidByRazorpayOrderId(razorpayOrderId, razorpayPaymentId, signature);
    if (!order) throw new ApiError(404, 'ORDER_NOT_FOUND', 'No order matches this payment');
    res.json({ data: toOrderDto(order) });
  } catch (err) {
    next(err);
  }
});
