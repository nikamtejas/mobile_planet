import { Router } from 'express';
import {
  buybackAdminUpdateSchema,
  buybackPriceRuleInputSchema,
  buybackPriceRuleUpdateSchema,
  refurbishIntakeSchema,
} from '@mobile-planet/types';
import type { BuybackAdminUpdate, RefurbishIntakeInput } from '@mobile-planet/types';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import type { AccessTokenPayload } from '../services/token.service';
import { writeAudit } from '../services/audit.service';
import * as buyback from '../services/buyback.service';

export const buybackAdminRouter = Router();
buybackAdminRouter.use(requireAuth, requireRole('admin', 'ops'));

function actorId(res: { locals: Record<string, unknown> }): string {
  return (res.locals.auth as AccessTokenPayload).sub;
}

/* ------- Buyback queue ------- */
buybackAdminRouter.get('/requests', async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    res.json({ data: await buyback.adminListRequests(status) });
  } catch (err) {
    next(err);
  }
});

buybackAdminRouter.patch(
  '/requests/:id/status',
  validateBody(buybackAdminUpdateSchema),
  async (req, res, next) => {
    try {
      const body = res.locals.validatedBody as BuybackAdminUpdate;
      res.json({ data: await buyback.adminUpdateStatus(req.params.id as string, body) });
    } catch (err) {
      next(err);
    }
  },
);

/* ------- Intake: accepted device → refurbished stock ------- */
buybackAdminRouter.post(
  '/requests/:id/refurbish',
  validateBody(refurbishIntakeSchema),
  async (req, res, next) => {
    try {
      const body = res.locals.validatedBody as RefurbishIntakeInput;
      res.status(201).json({ data: await buyback.refurbishFromRequest(req.params.id as string, body) });
    } catch (err) {
      next(err);
    }
  },
);

/* ------- Price rules (keep margins healthy) ------- */
buybackAdminRouter.get('/price-rules', async (_req, res, next) => {
  try {
    res.json({ data: await buyback.listRules() });
  } catch (err) {
    next(err);
  }
});

buybackAdminRouter.post('/price-rules', validateBody(buybackPriceRuleInputSchema), async (_req, res, next) => {
  try {
    const rule = await buyback.createRule(res.locals.validatedBody as object);
    await writeAudit({
      actorId: actorId(res),
      action: 'buyback.price_rule.create',
      target: rule.id,
      meta: { basePrice: rule.basePrice, model: rule.model, variant: rule.variant },
    });
    res.status(201).json({ data: rule });
  } catch (err) {
    next(err);
  }
});

buybackAdminRouter.patch(
  '/price-rules/:id',
  validateBody(buybackPriceRuleUpdateSchema),
  async (req, res, next) => {
    try {
      const rule = await buyback.updateRule(req.params.id as string, res.locals.validatedBody as object);
      await writeAudit({
        actorId: actorId(res),
        action: 'buyback.price_rule.update',
        target: rule.id,
        meta: { basePrice: rule.basePrice, active: rule.active },
      });
      res.json({ data: rule });
    } catch (err) {
      next(err);
    }
  },
);

buybackAdminRouter.delete('/price-rules/:id', async (req, res, next) => {
  try {
    await buyback.deleteRule(req.params.id as string);
    await writeAudit({
      actorId: actorId(res),
      action: 'buyback.price_rule.delete',
      target: req.params.id as string,
    });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
