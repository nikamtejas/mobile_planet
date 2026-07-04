import { Router } from 'express';
import {
  cloneStoreStockSchema,
  storeInputSchema,
  storeStockSetSchema,
  storeUpdateSchema,
} from '@mobile-planet/types';
import type { CloneStoreStockInput, StoreInput, StoreStockSet } from '@mobile-planet/types';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { ApiError } from '../utils/errors';
import * as stores from '../services/store.service';

export const storesAdminRouter = Router();
storesAdminRouter.use(requireAuth, requireRole('admin', 'catalog'));

/* ---- Per-store pickup stock ---- */

// One SKU across every store (catalog's store-availability editor).
storesAdminRouter.get('/stock', async (req, res, next) => {
  try {
    const sku = typeof req.query.sku === 'string' ? req.query.sku.trim() : '';
    if (!sku) throw new ApiError(422, 'SKU_REQUIRED', 'Provide a sku to look up');
    res.json({ data: await stores.listSkuStoreStock(sku) });
  } catch (err) {
    next(err);
  }
});
storesAdminRouter.get('/:id/stock', async (req, res, next) => {
  try {
    res.json({ data: await stores.listStoreStock(req.params.id as string) });
  } catch (err) {
    next(err);
  }
});

storesAdminRouter.put('/:id/stock', validateBody(storeStockSetSchema), async (req, res, next) => {
  try {
    const { sku, stock } = res.locals.validatedBody as StoreStockSet;
    res.json({ data: await stores.setStoreStock(req.params.id as string, sku, stock) });
  } catch (err) {
    next(err);
  }
});

// Copy every stock row from another store into this one (new-store bootstrap).
storesAdminRouter.post(
  '/:id/stock/clone',
  validateBody(cloneStoreStockSchema),
  async (req, res, next) => {
    try {
      const { fromStoreId } = res.locals.validatedBody as CloneStoreStockInput;
      res.json({ data: await stores.cloneStoreStock(fromStoreId, req.params.id as string) });
    } catch (err) {
      next(err);
    }
  },
);

// Remove every stock row for this store.
storesAdminRouter.delete('/:id/stock', async (req, res, next) => {
  try {
    res.json({ data: await stores.clearStoreStock(req.params.id as string) });
  } catch (err) {
    next(err);
  }
});

// Remove one SKU's stock row from this store.
storesAdminRouter.delete('/:id/stock/:sku', async (req, res, next) => {
  try {
    await stores.deleteStoreStock(req.params.id as string, req.params.sku as string);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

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
