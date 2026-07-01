import { Router } from 'express';
import type { CmsGroup } from '@mobile-planet/types';
import { listBanners, listSections } from '../services/cms.service';

// Public, read-only CMS content for the storefront (active items only).
export const cmsRouter = Router();

cmsRouter.get('/banners', async (_req, res, next) => {
  try {
    res.json({ data: await listBanners(true) });
  } catch (err) {
    next(err);
  }
});

cmsRouter.get('/sections', async (req, res, next) => {
  try {
    const group = typeof req.query.group === 'string' ? (req.query.group as CmsGroup) : undefined;
    res.json({ data: await listSections(group, true) });
  } catch (err) {
    next(err);
  }
});
