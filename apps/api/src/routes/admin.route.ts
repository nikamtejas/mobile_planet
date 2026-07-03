import { Router } from 'express';
import { storeSettingsInputSchema } from '@mobile-planet/types';
import type { StoreSettingsInput } from '@mobile-planet/types';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import type { AccessTokenPayload } from '../services/token.service';
import { getSettings, updateSettings } from '../services/settings.service';
import { writeAudit } from '../services/audit.service';

export const adminRouter = Router();

// Example RBAC-protected route: only users with the `admin` role pass.
adminRouter.get('/ping', requireAuth, requireRole('admin'), (_req, res) => {
  res.json({ ok: true, scope: 'admin' });
});

/* ---- Store policy settings (admin only) ---- */

adminRouter.get('/settings', requireAuth, requireRole('admin'), async (_req, res, next) => {
  try {
    res.json({ data: await getSettings() });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch(
  '/settings',
  requireAuth,
  requireRole('admin'),
  validateBody(storeSettingsInputSchema),
  async (_req, res, next) => {
    try {
      const body = res.locals.validatedBody as StoreSettingsInput;
      const settings = await updateSettings(body);
      await writeAudit({
        actorId: (res.locals.auth as AccessTokenPayload).sub,
        action: 'settings.update',
        target: 'store-settings',
        meta: body,
      });
      res.json({ data: settings });
    } catch (err) {
      next(err);
    }
  },
);
