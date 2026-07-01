import { Router } from 'express';
import { verifyWebhookSignature } from '../services/razorpay.service';
import { markOrderPaidByRazorpayOrderId } from '../services/order.service';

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
