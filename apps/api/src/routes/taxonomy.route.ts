import { Router } from 'express';
import * as catalog from '../services/catalog.service';

/** Public read-only brand list. */
export const brandsRouter = Router();
brandsRouter.get('/', async (_req, res, next) => {
  try {
    res.json({ data: await catalog.getBrands() });
  } catch (err) {
    next(err);
  }
});

/** Public read-only category list. */
export const categoriesRouter = Router();
categoriesRouter.get('/', async (_req, res, next) => {
  try {
    res.json({ data: await catalog.getCategories() });
  } catch (err) {
    next(err);
  }
});
