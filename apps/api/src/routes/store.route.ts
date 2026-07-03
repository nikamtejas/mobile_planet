import { Router } from 'express';
import { ApiError } from '../utils/errors';
import { findPickupStores, listStores, pickupSlots } from '../services/store.service';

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

/** GET /api/stores/dropoff-options — stores + appointment slots for dropping
 * off a return. Any store accepts returns, so no stock check is involved. */
storeRouter.get('/dropoff-options', async (_req, res, next) => {
  try {
    res.json({ data: { stores: await listStores(), slots: pickupSlots() } });
  } catch (err) {
    next(err);
  }
});

/** GET /api/stores/pickup?pincode=411001&skus=SKU1,SKU2 — stores ranked by
 * pincode proximity with per-store availability for the SKUs + appointment slots. */
storeRouter.get('/pickup', async (req, res, next) => {
  try {
    const pincode = typeof req.query.pincode === 'string' ? req.query.pincode.trim() : '';
    const skus =
      typeof req.query.skus === 'string'
        ? req.query.skus.split(',').map((s) => s.trim()).filter(Boolean)
        : [];
    if (!/^\d{6}$/.test(pincode)) {
      throw new ApiError(422, 'INVALID_PINCODE', 'Enter a valid 6-digit pincode');
    }
    if (skus.length === 0) {
      throw new ApiError(422, 'SKUS_REQUIRED', 'Provide at least one SKU to check');
    }
    res.json({ data: await findPickupStores(pincode, skus) });
  } catch (err) {
    next(err);
  }
});
