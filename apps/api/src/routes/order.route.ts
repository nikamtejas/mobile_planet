import fs from 'node:fs';
import { Router } from 'express';
import {
  createOrderSchema,
  refundDestinationInputSchema,
  returnRequestInputSchema,
} from '@mobile-planet/types';
import type {
  CreateOrderInput,
  RefundDestinationInput,
  ReturnRequestInput,
} from '@mobile-planet/types';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { ApiError } from '../utils/errors';
import type { AccessTokenPayload } from '../services/token.service';
import {
  createOrder,
  getOrder,
  listOrders,
  requestReturn,
  submitRefundDestination,
  sweepRefundsInBackground,
  toOrderDto,
} from '../services/order.service';

export const orderRouter = Router();
orderRouter.use(requireAuth);

function uid(res: { locals: Record<string, unknown> }): string {
  return (res.locals.auth as AccessTokenPayload).sub;
}

orderRouter.post('/', validateBody(createOrderSchema), async (_req, res, next) => {
  try {
    const body = res.locals.validatedBody as CreateOrderInput;
    const { order, razorpay } = await createOrder(uid(res), body);
    res.status(201).json({ data: toOrderDto(order, razorpay ? { razorpay } : {}) });
  } catch (err) {
    next(err);
  }
});

orderRouter.get('/', async (_req, res, next) => {
  try {
    const orders = await listOrders(uid(res));
    res.json({ data: orders.map((o) => toOrderDto(o)) });
  } catch (err) {
    next(err);
  }
});

orderRouter.get('/:id', async (req, res, next) => {
  try {
    const order = await getOrder(uid(res), req.params.id as string);
    // Self-progressing refund tracker: reconcile in-flight gateway refunds in
    // the background so the customer never waits on ops to "check status".
    sweepRefundsInBackground(order);
    res.json({ data: toOrderDto(order) });
  } catch (err) {
    next(err);
  }
});

// Request a return (refund or Return & Buy store credit) on a delivered order.
orderRouter.post('/:id/return', validateBody(returnRequestInputSchema), async (req, res, next) => {
  try {
    const body = res.locals.validatedBody as ReturnRequestInput;
    res.status(201).json({ data: await requestReturn(uid(res), req.params.id as string, body) });
  } catch (err) {
    next(err);
  }
});

// Where a COD refund should be paid out (UPI ID or bank account) — the payout
// then goes through Razorpay when the refund is initiated.
orderRouter.post(
  '/:id/refund-destination',
  validateBody(refundDestinationInputSchema),
  async (req, res, next) => {
    try {
      const body = res.locals.validatedBody as RefundDestinationInput;
      res.json({ data: await submitRefundDestination(uid(res), req.params.id as string, body) });
    } catch (err) {
      next(err);
    }
  },
);

orderRouter.get('/:id/invoice', async (req, res, next) => {
  try {
    const order = await getOrder(uid(res), req.params.id as string);
    if (!order.invoicePath || !fs.existsSync(order.invoicePath)) {
      throw new ApiError(404, 'INVOICE_NOT_READY', 'Invoice is not available yet');
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${order.orderNo}.pdf"`);
    fs.createReadStream(order.invoicePath).pipe(res);
  } catch (err) {
    next(err);
  }
});
