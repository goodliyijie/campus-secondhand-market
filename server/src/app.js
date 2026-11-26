import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import { config } from './config/index.js';
import { traceMiddleware, requestLogger } from './middleware/trace.js';
import { notFound, errorHandler } from './middleware/error.js';
import { ok } from './utils/response.js';
import { queryOne } from './db/pool.js';
import authRoutes from './modules/auth/auth.routes.js';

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

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
