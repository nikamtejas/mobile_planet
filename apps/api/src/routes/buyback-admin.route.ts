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
import * as buyback from '../services/buyback.service';

export const buybackAdminRouter = Router();
buybackAdminRouter.use(requireAuth, requireRole('admin', 'staff'));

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
    res.status(201).json({ data: await buyback.createRule(res.locals.validatedBody as object) });
  } catch (err) {
    next(err);
  }
});

buybackAdminRouter.patch(
  '/price-rules/:id',
  validateBody(buybackPriceRuleUpdateSchema),
  async (req, res, next) => {
    try {
      res.json({ data: await buyback.updateRule(req.params.id as string, res.locals.validatedBody as object) });
    } catch (err) {
      next(err);
    }
  },
);

buybackAdminRouter.delete('/price-rules/:id', async (req, res, next) => {
  try {
    await buyback.deleteRule(req.params.id as string);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
