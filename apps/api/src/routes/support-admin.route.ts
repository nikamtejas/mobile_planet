import { Router } from 'express';
import { supportMessageSchema, supportStatusUpdateSchema } from '@mobile-planet/types';
import type { SupportMessageInput, SupportStatusUpdate } from '@mobile-planet/types';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import type { AccessTokenPayload } from '../services/token.service';
import * as support from '../services/support.service';

export const supportAdminRouter = Router();
supportAdminRouter.use(requireAuth, requireRole('admin', 'ops'));

// All conversations (most recently updated first).
supportAdminRouter.get('/', async (_req, res, next) => {
  try {
    res.json({ data: await support.listThreads() });
  } catch (err) {
    next(err);
  }
});

// A single conversation's messages.
supportAdminRouter.get('/:id', async (req, res, next) => {
  try {
    res.json({ data: await support.getThreadById(req.params.id as string) });
  } catch (err) {
    next(err);
  }
});

// Staff reply.
supportAdminRouter.post('/:id/reply', validateBody(supportMessageSchema), async (req, res, next) => {
  try {
    const auth = res.locals.auth as AccessTokenPayload;
    const { body } = res.locals.validatedBody as SupportMessageInput;
    res.status(201).json({ data: await support.addStaffReply(req.params.id as string, auth.sub, body) });
  } catch (err) {
    next(err);
  }
});

// Open / close a conversation.
supportAdminRouter.patch('/:id', validateBody(supportStatusUpdateSchema), async (req, res, next) => {
  try {
    const { status } = res.locals.validatedBody as SupportStatusUpdate;
    res.json({ data: await support.setStatus(req.params.id as string, status) });
  } catch (err) {
    next(err);
  }
});
