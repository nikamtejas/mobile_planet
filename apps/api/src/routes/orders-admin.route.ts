import fs from 'node:fs';
import { Router } from 'express';
import {
  adminOrderQuerySchema,
  adminRefundQuerySchema,
  orderStatusUpdateSchema,
  refundInputSchema,
  returnDecisionSchema,
  returnPickupUpdateSchema,
  shipmentUpdateSchema,
} from '@mobile-planet/types';
import type {
  AdminOrderQuery,
  AdminRefundQuery,
  OrderStatusUpdate,
  RefundInput,
  ReturnDecision,
  ReturnPickupUpdate,
  ShipmentUpdate,
} from '@mobile-planet/types';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody, validateQuery } from '../middleware/validate';
import type { AccessTokenPayload } from '../services/token.service';
import { ApiError } from '../utils/errors';
import {
  adminGetOrder,
  adminListOrders,
  adminListRefunds,
  adminMarkPaid,
  adminUpdateStatus,
  completeManualRefund,
  decideReturn,
  receiveReturn,
  refundOrder,
  syncRefundStatus,
  updateReturnPickup,
  syncShipmentTracking,
  updateShipment,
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

// Refund/returns queue for the ops console (registered before '/:id').
ordersAdminRouter.get('/refunds', validateQuery(adminRefundQuerySchema), async (_req, res, next) => {
  try {
    res.json(await adminListRefunds(res.locals.validatedQuery as AdminRefundQuery));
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

// Approve / reject a customer's return request. Audited.
ordersAdminRouter.post('/:id/return', validateBody(returnDecisionSchema), async (req, res, next) => {
  try {
    const body = res.locals.validatedBody as ReturnDecision;
    const dto = await decideReturn(req.params.id as string, body, actorId(res));
    await writeAudit({
      actorId: actorId(res),
      action: `order.return_${body.action}`,
      target: dto.orderNo,
      meta: {
        type: dto.returnRequest?.type,
        ...(dto.returnRequest?.creditCouponCode ? { coupon: dto.returnRequest.creditCouponCode } : {}),
        ...(body.note ? { note: body.note } : {}),
      },
    });
    res.json({ data: dto });
  } catch (err) {
    next(err);
  }
});

// Returned item arrived (store drop-off / courier) and passed inspection —
// this is what actually releases the refund or store credit. Audited.
ordersAdminRouter.post('/:id/return/received', async (req, res, next) => {
  try {
    const dto = await receiveReturn(req.params.id as string, actorId(res));
    await writeAudit({
      actorId: actorId(res),
      action: 'order.return_received',
      target: dto.orderNo,
      meta: {
        type: dto.returnRequest?.type,
        method: dto.returnRequest?.method,
        ...(dto.returnRequest?.creditCouponCode ? { coupon: dto.returnRequest.creditCouponCode } : {}),
      },
    });
    res.json({ data: dto });
  } catch (err) {
    next(err);
  }
});

// Move a booked return pickup through its milestones (agent assigned, out for
// pickup with a location, picked up, failed attempt). Audited.
ordersAdminRouter.patch(
  '/:id/return/pickup',
  validateBody(returnPickupUpdateSchema),
  async (req, res, next) => {
    try {
      const body = res.locals.validatedBody as ReturnPickupUpdate;
      const dto = await updateReturnPickup(req.params.id as string, body, actorId(res));
      await writeAudit({
        actorId: actorId(res),
        action: 'order.return_pickup',
        target: dto.orderNo,
        meta: {
          ...(body.status ? { status: body.status } : {}),
          ...(body.agentName ? { agent: body.agentName } : {}),
          ...(body.location ? { location: body.location } : {}),
        },
      });
      res.json({ data: dto });
    } catch (err) {
      next(err);
    }
  },
);

// Move the forward shipment through its milestones (agent assigned, in
// transit, out for delivery, OTP-verified delivered, failed attempt). Audited.
ordersAdminRouter.patch(
  '/:id/shipment',
  validateBody(shipmentUpdateSchema),
  async (req, res, next) => {
    try {
      const body = res.locals.validatedBody as ShipmentUpdate;
      const dto = await updateShipment(req.params.id as string, body, actorId(res));
      await writeAudit({
        actorId: actorId(res),
        action: 'order.shipment',
        target: dto.orderNo,
        meta: {
          ...(body.status ? { status: body.status } : {}),
          ...(body.agentName ? { agent: body.agentName } : {}),
          ...(body.location ? { location: body.location } : {}),
        },
      });
      res.json({ data: dto });
    } catch (err) {
      next(err);
    }
  },
);

// Pull live tracking from Blue Dart and mirror new scans onto the shipment.
ordersAdminRouter.post('/:id/shipment/sync', async (req, res, next) => {
  try {
    res.json({ data: await syncShipmentTracking(req.params.id as string) });
  } catch (err) {
    next(err);
  }
});

// Confirm a manually-settled (COD bank/UPI) payout went out. Audited.
ordersAdminRouter.post('/:id/refunds/:refundId/complete', async (req, res, next) => {
  try {
    const dto = await completeManualRefund(req.params.id as string, req.params.refundId as string);
    await writeAudit({
      actorId: actorId(res),
      action: 'order.refund_completed',
      target: dto.orderNo,
      meta: { refundId: req.params.refundId },
    });
    res.json({ data: dto });
  } catch (err) {
    next(err);
  }
});

// "Check refund status": mirror the Razorpay refund state onto the order. Audited.
ordersAdminRouter.post('/:id/refunds/:refundId/sync', async (req, res, next) => {
  try {
    const dto = await syncRefundStatus(req.params.id as string, req.params.refundId as string);
    const rec = dto.refunds?.find((r) => r.refundId === req.params.refundId);
    await writeAudit({
      actorId: actorId(res),
      action: 'order.refund_synced',
      target: dto.orderNo,
      meta: { refundId: req.params.refundId, status: rec?.status },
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
