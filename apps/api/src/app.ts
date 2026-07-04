import express from 'express';
import compression from 'compression';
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
import { ordersAdminRouter } from './routes/orders-admin.route';
import { couponsAdminRouter } from './routes/coupons-admin.route';
import { storesAdminRouter } from './routes/stores-admin.route';
import { cmsAdminRouter } from './routes/cms-admin.route';
import { dashboardRouter } from './routes/dashboard.route';
import { auditRouter } from './routes/audit.route';
import { usersAdminRouter } from './routes/users-admin.route';
import { supportAdminRouter } from './routes/support-admin.route';
import { supportRouter } from './routes/support.route';
import { cmsRouter } from './routes/cms.route';
import { storeRouter } from './routes/store.route';
import { newsletterRouter } from './routes/newsletter.route';
import { cartRouter } from './routes/cart.route';
import { addressRouter } from './routes/address.route';
import { serviceabilityRouter } from './routes/serviceability.route';
import { orderRouter } from './routes/order.route';
import { paymentRouter } from './routes/payment.route';
import { settingsRouter } from './routes/settings.route';
import { errorHandler, notFound } from './middleware/error';

/** Build the Express app (no listen) so it can be imported in tests too. */
export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  // Gzip JSON responses — the browser consumes this API directly (typeahead,
  // cart, reviews, admin), where catalog payloads compress ~5-10×.
  app.use(compression());
  app.use(
    cors({
      // Allow the configured origins; also allow same-origin/no-origin requests
      // (curl, server-to-server, mobile webviews) which send no Origin header.
      origin: (origin, cb) => {
        if (!origin || env.CORS_ORIGIN.includes(origin)) return cb(null, true);
        cb(new Error(`Origin ${origin} not allowed by CORS`));
      },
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
  // Auth endpoints get a much stricter limit (OTP/password brute-force protection).
  const authLimiter = rateLimit({
    windowMs: 10 * 60_000, // 10 minutes
    max: env.NODE_ENV === 'test' ? 10_000 : 30,
    standardHeaders: true,
    legacyHeaders: false,
  });

  // Public catalog reads are safe to cache briefly at the CDN/browser edge.
  const cachePublic: express.RequestHandler = (req, res, next) => {
    if (req.method === 'GET') res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300');
    next();
  };

  app.use('/health', healthRouter);
  app.use('/api/auth', authLimiter, authRouter);
  app.use('/api/admin/catalog', catalogAdminRouter);
  app.use('/api/admin/buyback', buybackAdminRouter);
  app.use('/api/admin/reviews', reviewsAdminRouter);
  app.use('/api/admin/orders', ordersAdminRouter);
  app.use('/api/admin/coupons', couponsAdminRouter);
  app.use('/api/admin/stores', storesAdminRouter);
  app.use('/api/admin/cms', cmsAdminRouter);
  app.use('/api/admin/dashboard', dashboardRouter);
  app.use('/api/admin/audit', auditRouter);
  app.use('/api/admin/users', usersAdminRouter);
  app.use('/api/admin/support', supportAdminRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/products', cachePublic, productsRouter);
  app.use('/api/search', cachePublic, searchRouter);
  app.use('/api/brands', cachePublic, brandsRouter);
  app.use('/api/categories', cachePublic, categoriesRouter);
  app.use('/api/cart', cartRouter);
  app.use('/api/addresses', addressRouter);
  app.use('/api/serviceability', serviceabilityRouter);
  app.use('/api/orders', orderRouter);
  app.use('/api/payments', paymentRouter);
  app.use('/api/buyback', buybackRouter);
  app.use('/api/support', supportRouter);
  app.use('/api/stores', storeRouter);
  app.use('/api/cms', cachePublic, cmsRouter);
  app.use('/api/newsletter', newsletterRouter);
  app.use('/api/settings', settingsRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
