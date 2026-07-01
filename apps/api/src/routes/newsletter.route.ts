import { Router } from 'express';
import { newsletterSchema } from '@mobile-planet/types';
import type { NewsletterInput } from '@mobile-planet/types';
import { validateBody } from '../middleware/validate';
import { subscribe } from '../services/newsletter.service';

export const newsletterRouter = Router();

/** POST /api/newsletter/subscribe — public, idempotent opt-in. */
newsletterRouter.post('/subscribe', validateBody(newsletterSchema), async (_req, res, next) => {
  try {
    const { email } = res.locals.validatedBody as NewsletterInput;
    await subscribe(email);
    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
});
