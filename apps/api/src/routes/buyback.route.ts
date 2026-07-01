import { Router } from 'express';
import {
  BUYBACK_QUESTIONS,
  buybackQuoteInputSchema,
  buybackRequestInputSchema,
  buybackRespondSchema,
} from '@mobile-planet/types';
import type { BuybackQuoteInput, BuybackRequestInput, BuybackRespond } from '@mobile-planet/types';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import type { AccessTokenPayload } from '../services/token.service';
import * as buyback from '../services/buyback.service';

export const buybackRouter = Router();

function uid(res: { locals: Record<string, unknown> }): string {
  return (res.locals.auth as AccessTokenPayload).sub;
}

/* ------- Public: questionnaire + device pickers + instant quote ------- */
buybackRouter.get('/questions', (_req, res) => {
  res.json({ data: BUYBACK_QUESTIONS });
});

buybackRouter.get('/models', async (req, res, next) => {
  try {
    const brand = typeof req.query.brand === 'string' ? req.query.brand : '';
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    res.json({ data: await buyback.getModels(brand, q) });
  } catch (err) {
    next(err);
  }
});

buybackRouter.get('/variants', async (req, res, next) => {
  try {
    const model = typeof req.query.model === 'string' ? req.query.model : '';
    res.json({ data: await buyback.getVariants(model) });
  } catch (err) {
    next(err);
  }
});

buybackRouter.post('/quote', validateBody(buybackQuoteInputSchema), async (_req, res, next) => {
  try {
    const body = res.locals.validatedBody as BuybackQuoteInput;
    res.json({ data: await buyback.previewQuote(body.sku, body.answers) });
  } catch (err) {
    next(err);
  }
});

/* ------- Auth: trade-in requests ------- */
buybackRouter.post(
  '/requests',
  requireAuth,
  validateBody(buybackRequestInputSchema),
  async (_req, res, next) => {
    try {
      const body = res.locals.validatedBody as BuybackRequestInput;
      res.status(201).json({ data: await buyback.createRequest(uid(res), body) });
    } catch (err) {
      next(err);
    }
  },
);

buybackRouter.get('/requests', requireAuth, async (_req, res, next) => {
  try {
    res.json({ data: await buyback.listRequests(uid(res)) });
  } catch (err) {
    next(err);
  }
});

// NOTE: must precede '/requests/:id'
buybackRouter.get('/requests/applicable', requireAuth, async (_req, res, next) => {
  try {
    res.json({ data: await buyback.listApplicable(uid(res)) });
  } catch (err) {
    next(err);
  }
});

buybackRouter.get('/requests/:id', requireAuth, async (req, res, next) => {
  try {
    const r = await buyback.getRequest(uid(res), req.params.id as string);
    res.json({ data: buyback.toRequestDto(r) });
  } catch (err) {
    next(err);
  }
});

buybackRouter.post(
  '/requests/:id/respond',
  requireAuth,
  validateBody(buybackRespondSchema),
  async (req, res, next) => {
    try {
      const body = res.locals.validatedBody as BuybackRespond;
      res.json({ data: await buyback.respondToRevision(uid(res), req.params.id as string, body.accept) });
    } catch (err) {
      next(err);
    }
  },
);
