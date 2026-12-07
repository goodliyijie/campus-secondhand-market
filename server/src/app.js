import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import { config } from './config/index.js';
import { traceMiddleware, requestLogger } from './middleware/trace.js';
import { notFound, errorHandler } from './middleware/error.js';
import { ok } from './utils/response.js';
import { queryOne } from './db/pool.js';
import authRoutes from './modules/auth/auth.routes.js';
import itemRoutes, { meItemRouter, adminItemRouter } from './modules/item/item.routes.js';
import orderRoutes, { meOrderRouter, payRouter } from './modules/order/order.routes.js';
import { orderReviewRouter, userReviewRouter, creditRouter } from './modules/review/review.routes.js';
import { adminDashboardRouter } from './modules/admin/dashboard.routes.js';
import { adminUserRouter } from './modules/admin/users.routes.js';
import { adminDictRouter } from './modules/admin/dict.routes.js';
import { reportRouter, meReportRouter, adminReportRouter } from './modules/report/report.routes.js';
import { categoryRouter, tagRouter, locationRouter } from './modules/catalog/catalog.routes.js';

export function createApp() {
  const app = express();

  // 本地前端（5173）直连后端时需要带 Cookie；同源代理下不会触发跨域
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || config.corsOrigins.includes(origin)) return callback(null, true);
        return callback(null, false);
      },
      credentials: true
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false }));
  app.use(cookieParser());
  app.use(traceMiddleware);
  app.use(requestLogger);

  app.get(`${config.apiPrefix}/health`, async (req, res, next) => {
    try {
      const row = await queryOne('SELECT 1 AS ok');
      return ok(res, { status: 'up', db: row?.ok === 1 ? 'up' : 'down', env: config.env });
    } catch (error) {
      next(error);
    }
  });

  app.use(`${config.apiPrefix}/auth`, authRoutes);
  app.use(`${config.apiPrefix}/items`, itemRoutes);
  app.use(`${config.apiPrefix}/me/items`, meItemRouter);
  app.use(`${config.apiPrefix}/admin/items`, adminItemRouter);
  app.use(`${config.apiPrefix}/orders`, orderRoutes);
  app.use(`${config.apiPrefix}/me/orders`, meOrderRouter);
  app.use(`${config.apiPrefix}/pay`, payRouter);
  app.use(`${config.apiPrefix}/orders`, orderReviewRouter);
  app.use(`${config.apiPrefix}/users`, userReviewRouter);
  app.use(`${config.apiPrefix}/me/credit`, creditRouter);
  app.use(`${config.apiPrefix}/admin/dashboard`, adminDashboardRouter);
  app.use(`${config.apiPrefix}/admin/users`, adminUserRouter);
  app.use(`${config.apiPrefix}/admin/dict`, adminDictRouter);
  app.use(`${config.apiPrefix}/reports`, reportRouter);
  app.use(`${config.apiPrefix}/me/reports`, meReportRouter);
  app.use(`${config.apiPrefix}/admin/reports`, adminReportRouter);
  app.use(`${config.apiPrefix}/categories`, categoryRouter);
  app.use(`${config.apiPrefix}/tags`, tagRouter);
  app.use(`${config.apiPrefix}/locations`, locationRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
