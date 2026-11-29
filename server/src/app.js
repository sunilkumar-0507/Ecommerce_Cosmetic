import express, { Router } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { config } from './config.js';
import { loadSession, requireStaff } from './middleware/auth.js';
import { csrfGuard, errorHandler, notFoundHandler, invalidateOnWrite } from './middleware/common.js';
import { publicRouter } from './routes/public.js';
import { authRouter } from './routes/auth.js';
import { cartRouter } from './routes/cart.js';
import { accountRouter } from './routes/account.js';
import { productsRouter } from './routes/admin/products.js';
import { catalogAdminRouter } from './routes/admin/catalog.js';
import { ordersAdminRouter } from './routes/admin/orders.js';
import { storeAdminRouter } from './routes/admin/store.js';
import { merchAdminRouter } from './routes/admin/merch.js';
import { seoRouter, spaHandler } from './routes/seo.js';
import { UPLOAD_DIR } from './lib/storage.js';
import { getSettings } from './services/settings.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'img-src': ["'self'", 'data:', 'https:'],
        'font-src': ["'self'", 'https://fonts.gstatic.com'],
        'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        'script-src': ["'self'"],
      },
    },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }));
  app.use(cors({ origin: config.corsOrigins, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // Uploaded images: served as static files with no script execution.
  app.use(config.storage.publicPath, express.static(UPLOAD_DIR, { maxAge: '30d', immutable: true, setHeaders: (res) => res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'") }));

  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  const api = Router();
  api.use(loadSession);
  api.use(csrfGuard);

  // Maintenance mode blocks checkout but keeps browsing available.
  api.use('/checkout', async (req, _res, next) => {
    if (req.method === 'POST' && req.path === '/' && (await getSettings()).maintenance.enabled && !req.user?.is_staff) {
      const e = new Error('Checkout is temporarily paused for maintenance. Please try again soon.');
      e.status = 503;
      throw e;
    }
    next();
  });

  api.use('/auth', authRouter);
  api.use('/account', accountRouter);
  api.use(cartRouter);
  api.use(publicRouter);

  const admin = Router();
  admin.use(requireStaff, invalidateOnWrite);
  admin.use(productsRouter, catalogAdminRouter, ordersAdminRouter, storeAdminRouter, merchAdminRouter);
  api.use('/admin', admin);

  api.use(notFoundHandler);
  app.use('/api', api);
  app.use(seoRouter);

  if (config.isProd) {
    const dist = path.resolve(here, '../../client/dist');
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.use(spaHandler(dist));
  }

  app.use(errorHandler);
  return app;
}
