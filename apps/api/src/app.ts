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
import { buybackRouter } from './routes/buyback.route';
import { buybackAdminRouter } from './routes/buyback-admin.route';
import { reviewsAdminRouter } from './routes/reviews-admin.route';
import { storeRouter } from './routes/store.route';
import { newsletterRouter } from './routes/newsletter.route';
import { cartRouter } from './routes/cart.route';
import { addressRouter } from './routes/address.route';
import { serviceabilityRouter } from './routes/serviceability.route';
import { orderRouter } from './routes/order.route';
import { paymentRouter } from './routes/payment.route';
import { errorHandler, notFound } from './middleware/error';

/** Build the Express app (no listen) so it can be imported in tests too. */
export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Cart-Id'],
      exposedHeaders: ['X-Cart-Id'],
    }),
  );
  // Capture the raw body so the Razorpay webhook can verify the HMAC signature.
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as unknown as { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );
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
  app.use('/api/admin/buyback', buybackAdminRouter);
  app.use('/api/admin/reviews', reviewsAdminRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/products', productsRouter);
  app.use('/api/search', searchRouter);
  app.use('/api/brands', brandsRouter);
  app.use('/api/categories', categoriesRouter);
  app.use('/api/cart', cartRouter);
  app.use('/api/addresses', addressRouter);
  app.use('/api/serviceability', serviceabilityRouter);
  app.use('/api/orders', orderRouter);
  app.use('/api/payments', paymentRouter);
  app.use('/api/buyback', buybackRouter);
  app.use('/api/stores', storeRouter);
  app.use('/api/newsletter', newsletterRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
