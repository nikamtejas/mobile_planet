import fs from 'node:fs';
import { Router } from 'express';
import { adminOrderQuerySchema, orderStatusUpdateSchema, refundInputSchema } from '@mobile-planet/types';
import type { AdminOrderQuery, OrderStatusUpdate, RefundInput } from '@mobile-planet/types';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody, validateQuery } from '../middleware/validate';
import type { AccessTokenPayload } from '../services/token.service';
import { ApiError } from '../utils/errors';
import {
  adminGetOrder,
  adminListOrders,
  adminMarkPaid,
  adminUpdateStatus,
  refundOrder,
} from '../services/order.service';
import { OrderModel } from '../models/order.model';
import { writeAudit } from '../services/audit.service';

export const ordersAdminRouter = Router();
// Order management + refunds is an ops (fulfilment) capability.
ordersAdminRouter.use(requireAuth, requireRole('admin', 'ops'));

function actorId(res: { locals: Record<string, unknown> }): string {
  return (res.locals.auth as AccessTokenPayload).sub;
}

ordersAdminRouter.get('/', validateQuery(adminOrderQuerySchema), async (_req, res, next) => {
  try {
    res.json(await adminListOrders(res.locals.validatedQuery as AdminOrderQuery));
  } catch (err) {
    next(err);
  }
});

ordersAdminRouter.get('/:id', async (req, res, next) => {
  try {
    res.json({ data: await adminGetOrder(req.params.id as string) });
  } catch (err) {
    next(err);
  }
});

ordersAdminRouter.patch(
  '/:id/status',
  validateBody(orderStatusUpdateSchema),
  async (req, res, next) => {
    try {
      const { status } = res.locals.validatedBody as OrderStatusUpdate;
      res.json({ data: await adminUpdateStatus(req.params.id as string, status) });
    } catch (err) {
      next(err);
    }
  },
);

// Mark a COD order as paid (cash collected). Audited.
ordersAdminRouter.post('/:id/mark-paid', async (req, res, next) => {
  try {
    const dto = await adminMarkPaid(req.params.id as string);
    await writeAudit({
      actorId: actorId(res),
      action: 'order.mark_paid',
      target: dto.orderNo,
      meta: { paymentMethod: dto.paymentMethod },
    });
    res.json({ data: dto });
  } catch (err) {
    next(err);
  }
});

ordersAdminRouter.post('/:id/refund', validateBody(refundInputSchema), async (req, res, next) => {
  try {
    const body = res.locals.validatedBody as RefundInput;
    const id = req.params.id as string;
    const dto = await refundOrder(id, body);
    // Refunds are sensitive — always audited.
    await writeAudit({
      actorId: actorId(res),
      action: 'order.refund',
      target: dto.orderNo,
      meta: { amount: dto.refund?.amount, status: dto.refund?.status, reason: body.reason },
    });
    res.json({ data: dto });
  } catch (err) {
    next(err);
  }
});

ordersAdminRouter.get('/:id/invoice', async (req, res, next) => {
  try {
    const order = await OrderModel.findById(req.params.id as string);
    if (!order) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order not found');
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
