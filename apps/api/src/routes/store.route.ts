import { Router, type Request } from 'express';
import { ApiError } from '../utils/errors';
import { findDropoffStores, findPickupStores, listStores } from '../services/store.service';

export const storeRouter = Router();

/** Optional ?lat=&lng= (browser geolocation) and ?pincode= search origin. */
function searchInput(req: Request): { pincode?: string; lat?: number; lng?: number } {
  const pincode = typeof req.query.pincode === 'string' ? req.query.pincode.trim() : '';
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  const hasCoords =
    Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  return {
    ...(/^\d{6}$/.test(pincode) ? { pincode } : {}),
    ...(hasCoords ? { lat, lng } : {}),
  };
}

/** GET /api/stores?q= — public store locator list. */
storeRouter.get('/', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    res.json({ data: await listStores(q) });
  } catch (err) {
    next(err);
  }
});

/** GET /api/stores/dropoff-options?pincode=&lat=&lng= — stores for dropping
 * off a return, ranked by distance from the customer when an origin is given,
 * with live open/closed info and per-store appointment slots. Any store
 * accepts returns, so no stock check is involved. */
storeRouter.get('/dropoff-options', async (req, res, next) => {
  try {
    res.json({ data: await findDropoffStores(searchInput(req)) });
  } catch (err) {
    next(err);
  }
});

/** GET /api/stores/pickup?pincode=411001&skus=SKU1,SKU2&lat=&lng= — stores
 * ranked by distance (from browser coordinates or the geocoded pincode) with
 * per-store availability for the SKUs, open/closed status and appointment
 * slots that fit each store's opening hours. */
storeRouter.get('/pickup', async (req, res, next) => {
  try {
    const input = searchInput(req);
    const skus =
      typeof req.query.skus === 'string'
        ? req.query.skus.split(',').map((s) => s.trim()).filter(Boolean)
        : [];
    if (!input.pincode && input.lat === undefined) {
      throw new ApiError(422, 'INVALID_PINCODE', 'Enter a valid 6-digit pincode');
    }
    if (skus.length === 0) {
      throw new ApiError(422, 'SKUS_REQUIRED', 'Provide at least one SKU to check');
    }
    res.json({ data: await findPickupStores(input, skus) });
  } catch (err) {
    next(err);
  }
});
