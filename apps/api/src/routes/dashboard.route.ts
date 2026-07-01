import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth';
import { getDashboard } from '../services/dashboard.service';

export const dashboardRouter = Router();
// Any staff role may view the dashboard.
dashboardRouter.use(requireAuth, requireRole('admin', 'ops', 'catalog'));

dashboardRouter.get('/', async (_req, res, next) => {
  try {
    res.json({ data: await getDashboard() });
  } catch (err) {
    next(err);
  }
});
