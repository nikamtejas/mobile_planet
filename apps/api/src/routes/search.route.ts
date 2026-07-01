import { Router } from 'express';
import { typeaheadQuerySchema } from '@mobile-planet/types';
import type { TypeaheadQuery } from '@mobile-planet/types';
import { validateQuery } from '../middleware/validate';
import * as catalog from '../services/catalog.service';

export const searchRouter = Router();

/** GET /api/search/typeahead?q=... — fast minimal suggestions. */
searchRouter.get('/typeahead', validateQuery(typeaheadQuerySchema), async (_req, res, next) => {
  try {
    res.json(await catalog.typeahead(res.locals.validatedQuery as TypeaheadQuery));
  } catch (err) {
    next(err);
  }
});
