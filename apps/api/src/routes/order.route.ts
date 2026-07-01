import fs from 'node:fs';
import { Router } from 'express';
import { createOrderSchema } from '@mobile-planet/types';
import type { CreateOrderInput } from '@mobile-planet/types';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { ApiError } from '../utils/errors';
import type { AccessTokenPayload } from '../services/token.service';
import { createOrder, getOrder, listOrders, toOrderDto } from '../services/order.service';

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
    res.json({ data: toOrderDto(order) });
  } catch (err) {
    next(err);
  }
});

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
