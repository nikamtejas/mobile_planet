import { Router } from 'express';
import { storeInputSchema, storeUpdateSchema } from '@mobile-planet/types';
import type { StoreInput } from '@mobile-planet/types';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import * as stores from '../services/store.service';

export const storesAdminRouter = Router();
storesAdminRouter.use(requireAuth, requireRole('admin', 'catalog'));

storesAdminRouter.get('/', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    res.json({ data: await stores.listStores(q) });
  } catch (err) {
    next(err);
  }
});

storesAdminRouter.post('/', validateBody(storeInputSchema), async (_req, res, next) => {
  try {
    const dto = await stores.createStore(res.locals.validatedBody as StoreInput);
    res.status(201).json({ data: dto });
  } catch (err) {
    next(err);
  }
});

storesAdminRouter.patch('/:id', validateBody(storeUpdateSchema), async (req, res, next) => {
  try {
    const dto = await stores.updateStore(
      req.params.id as string,
      res.locals.validatedBody as Partial<StoreInput>,
    );
    res.json({ data: dto });
  } catch (err) {
    next(err);
  }
});

storesAdminRouter.delete('/:id', async (req, res, next) => {
  try {
    await stores.deleteStore(req.params.id as string);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
