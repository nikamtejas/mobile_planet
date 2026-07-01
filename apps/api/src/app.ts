import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import { env } from './config/env';
import { healthRouter } from './routes/health.route';
import { productsRouter } from './routes/products.route';
import { authRouter } from './routes/auth.route';
import { adminRouter } from './routes/admin.route';
import { searchRouter } from './routes/search.route';
import { brandsRouter, categoriesRouter } from './routes/taxonomy.route';
import { catalogAdminRouter } from './routes/catalog-admin.route';
import { errorHandler, notFound } from './middleware/error';

/** Build the Express app (no listen) so it can be imported in tests too. */
export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN }));
  app.use(express.json({ limit: '1mb' }));
  if (env.NODE_ENV !== 'test') {
    app.use(pinoHttp());
  }
  app.use(
    rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.RATE_LIMIT_MAX,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );

  app.use('/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/admin/catalog', catalogAdminRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/products', productsRouter);
  app.use('/api/search', searchRouter);
  app.use('/api/brands', brandsRouter);
  app.use('/api/categories', categoriesRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
