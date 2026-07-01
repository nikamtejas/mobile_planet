import { Router } from 'express';
import { listStores } from '../services/store.service';

export const storeRouter = Router();

/** GET /api/stores?q= — public store locator list. */
storeRouter.get('/', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    res.json({ data: await listStores(q) });
  } catch (err) {
    next(err);
  }
});
