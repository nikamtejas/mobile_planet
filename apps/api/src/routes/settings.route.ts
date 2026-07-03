import { Router } from 'express';
import { getSettings } from '../services/settings.service';

export const settingsRouter = Router();

/** Public store policy (return window etc.) — the storefront shows deadlines
 *  from this, so it must reflect admin changes immediately (no caching). */
settingsRouter.get('/', async (_req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ data: await getSettings() });
  } catch (err) {
    next(err);
  }
});
