import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth';
import { listAudit } from '../services/audit.service';

export const auditRouter = Router();
// The audit trail is admin-only.
auditRouter.use(requireAuth, requireRole('admin'));

auditRouter.get('/', async (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 100, 500);
    res.json({ data: await listAudit(limit) });
  } catch (err) {
    next(err);
  }
});
