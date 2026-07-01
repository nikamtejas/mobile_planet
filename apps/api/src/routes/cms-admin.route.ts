import { Router } from 'express';
import {
  bannerInputSchema,
  bannerUpdateSchema,
  cmsSectionInputSchema,
  cmsSectionUpdateSchema,
} from '@mobile-planet/types';
import type { BannerInput, CmsGroup, CmsSectionInput } from '@mobile-planet/types';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import * as cms from '../services/cms.service';

export const cmsAdminRouter = Router();
// Home banners + Shop-by-* sections are merchandising (catalog role).
cmsAdminRouter.use(requireAuth, requireRole('admin', 'catalog'));

/* ----------------------------- Banners ----------------------------- */
cmsAdminRouter.get('/banners', async (_req, res, next) => {
  try {
    res.json({ data: await cms.listBanners(false) });
  } catch (err) {
    next(err);
  }
});

cmsAdminRouter.post('/banners', validateBody(bannerInputSchema), async (_req, res, next) => {
  try {
    res.status(201).json({ data: await cms.createBanner(res.locals.validatedBody as BannerInput) });
  } catch (err) {
    next(err);
  }
});

cmsAdminRouter.patch('/banners/:id', validateBody(bannerUpdateSchema), async (req, res, next) => {
  try {
    const dto = await cms.updateBanner(
      req.params.id as string,
      res.locals.validatedBody as Partial<BannerInput>,
    );
    res.json({ data: dto });
  } catch (err) {
    next(err);
  }
});

cmsAdminRouter.delete('/banners/:id', async (req, res, next) => {
  try {
    await cms.deleteBanner(req.params.id as string);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

/* ----------------------------- Sections ----------------------------- */
cmsAdminRouter.get('/sections', async (req, res, next) => {
  try {
    const group = typeof req.query.group === 'string' ? (req.query.group as CmsGroup) : undefined;
    res.json({ data: await cms.listSections(group, false) });
  } catch (err) {
    next(err);
  }
});

cmsAdminRouter.post('/sections', validateBody(cmsSectionInputSchema), async (_req, res, next) => {
  try {
    res
      .status(201)
      .json({ data: await cms.createSection(res.locals.validatedBody as CmsSectionInput) });
  } catch (err) {
    next(err);
  }
});

cmsAdminRouter.patch('/sections/:id', validateBody(cmsSectionUpdateSchema), async (req, res, next) => {
  try {
    const dto = await cms.updateSection(
      req.params.id as string,
      res.locals.validatedBody as Partial<CmsSectionInput>,
    );
    res.json({ data: dto });
  } catch (err) {
    next(err);
  }
});

cmsAdminRouter.delete('/sections/:id', async (req, res, next) => {
  try {
    await cms.deleteSection(req.params.id as string);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
