import { Router } from 'express';
import { supportMessageSchema } from '@mobile-planet/types';
import type { SupportMessageInput } from '@mobile-planet/types';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import type { AccessTokenPayload } from '../services/token.service';
import * as support from '../services/support.service';

export const supportRouter = Router();
supportRouter.use(requireAuth);

// The signed-in customer's (single) support conversation.
supportRouter.get('/', async (_req, res, next) => {
  try {
    const auth = res.locals.auth as AccessTokenPayload;
    res.json({ data: await support.getUserThread(auth.sub) });
  } catch (err) {
    next(err);
  }
});

// Send a message to support.
supportRouter.post('/messages', validateBody(supportMessageSchema), async (_req, res, next) => {
  try {
    const auth = res.locals.auth as AccessTokenPayload;
    const { body } = res.locals.validatedBody as SupportMessageInput;
    res.status(201).json({ data: await support.addUserMessage(auth.sub, body) });
  } catch (err) {
    next(err);
  }
});
