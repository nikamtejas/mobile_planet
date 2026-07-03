import { Router } from 'express';
import {
  brandInputSchema,
  brandUpdateSchema,
  categoryInputSchema,
  categoryUpdateSchema,
  productInputSchema,
  productUpdateSchema,
  variantInputSchema,
  variantUpdateSchema,
} from '@mobile-planet/types';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { memoryUpload } from '../middleware/upload';
import { ApiError } from '../utils/errors';
import { uploadImage } from '../services/cloudinary';
import * as catalog from '../services/catalog.service';

export const catalogAdminRouter = Router();

// Everything here requires an authenticated admin or staff member.
catalogAdminRouter.use(requireAuth, requireRole('admin', 'catalog'));

/* ----------------------------- Brands ----------------------------- */
catalogAdminRouter.get('/brands', async (_req, res, next) => {
  try {
    res.json({ data: await catalog.listBrands() });
  } catch (err) {
    next(err);
  }
});
catalogAdminRouter.post('/brands', validateBody(brandInputSchema), async (_req, res, next) => {
  try {
    res.status(201).json({ data: await catalog.createBrand(res.locals.validatedBody as object) });
  } catch (err) {
    next(err);
  }
});
catalogAdminRouter.patch('/brands/:id', validateBody(brandUpdateSchema), async (req, res, next) => {
  try {
    res.json({ data: await catalog.updateBrand(req.params.id as string, res.locals.validatedBody as object) });
  } catch (err) {
    next(err);
  }
});
catalogAdminRouter.delete('/brands/:id', async (req, res, next) => {
  try {
    await catalog.deleteBrand(req.params.id);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

/* ----------------------------- Categories ----------------------------- */
catalogAdminRouter.get('/categories', async (_req, res, next) => {
  try {
    res.json({ data: await catalog.listCategories() });
  } catch (err) {
    next(err);
  }
});
catalogAdminRouter.post('/categories', validateBody(categoryInputSchema), async (_req, res, next) => {
  try {
    res.status(201).json({ data: await catalog.createCategory(res.locals.validatedBody as object) });
  } catch (err) {
    next(err);
  }
});
catalogAdminRouter.patch(
  '/categories/:id',
  validateBody(categoryUpdateSchema),
  async (req, res, next) => {
    try {
      res.json({
        data: await catalog.updateCategory(req.params.id as string, res.locals.validatedBody as object),
      });
    } catch (err) {
      next(err);
    }
  },
);
catalogAdminRouter.delete('/categories/:id', async (req, res, next) => {
  try {
    await catalog.deleteCategory(req.params.id);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

/* ----------------------------- Products ----------------------------- */
catalogAdminRouter.post('/products', validateBody(productInputSchema), async (_req, res, next) => {
  try {
    res.status(201).json({ data: await catalog.createProduct(res.locals.validatedBody as object) });
  } catch (err) {
    next(err);
  }
});
catalogAdminRouter.patch(
  '/products/:id',
  validateBody(productUpdateSchema),
  async (req, res, next) => {
    try {
      res.json({
        data: await catalog.updateProduct(req.params.id as string, res.locals.validatedBody as object),
      });
    } catch (err) {
      next(err);
    }
  },
);
catalogAdminRouter.delete('/products/:id', async (req, res, next) => {
  try {
    await catalog.deleteProduct(req.params.id);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

/* ----------------------------- Variants ----------------------------- */
catalogAdminRouter.post(
  '/products/:productId/variants',
  validateBody(variantInputSchema),
  async (req, res, next) => {
    try {
      res.status(201).json({
        data: await catalog.createVariant(
          req.params.productId as string,
          res.locals.validatedBody as object,
        ),
      });
    } catch (err) {
      next(err);
    }
  },
);
catalogAdminRouter.patch('/variants/:id', validateBody(variantUpdateSchema), async (req, res, next) => {
  try {
    res.json({ data: await catalog.updateVariant(req.params.id as string, res.locals.validatedBody as object) });
  } catch (err) {
    next(err);
  }
});
catalogAdminRouter.delete('/variants/:id', async (req, res, next) => {
  try {
    await catalog.deleteVariant(req.params.id);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

/* ----------------------------- Media upload ----------------------------- */
catalogAdminRouter.post('/upload', memoryUpload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) throw new ApiError(400, 'NO_FILE', 'Expected a file field named "file"');
    res.status(201).json({ data: await uploadImage(req.file.buffer) });
  } catch (err) {
    next(err);
  }
});

/* -------------------------- CSV / Excel bulk import -------------------------- */
catalogAdminRouter.post('/products/import', memoryUpload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      throw new ApiError(400, 'NO_FILE', 'Expected a CSV or Excel file field named "file"');
    }
    const name = req.file.originalname.toLowerCase();
    const isExcel =
      name.endsWith('.xlsx') ||
      name.endsWith('.xls') ||
      req.file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      req.file.mimetype === 'application/vnd.ms-excel';
    const report = isExcel
      ? await catalog.importProductsExcel(req.file.buffer)
      : await catalog.importProductsCsv(req.file.buffer.toString('utf8'));
    res.status(report.failedRows > 0 ? 207 : 200).json({ data: report });
  } catch (err) {
    next(err);
  }
});
