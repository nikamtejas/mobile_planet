import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth';

export const adminRouter = Router();

// Example RBAC-protected route: only users with the `admin` role pass.
adminRouter.get('/ping', requireAuth, requireRole('admin'), (_req, res) => {
  res.json({ ok: true, scope: 'admin' });
});
