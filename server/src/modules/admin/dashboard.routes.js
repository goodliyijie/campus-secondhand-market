import { Router } from 'express';
import { ok } from '../../utils/response.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { getDashboard, getSummary } from './dashboard.service.js';

/** 数据看板（挂载到 /api/admin/dashboard，仅 admin） */
export const adminDashboardRouter = Router();

adminDashboardRouter.get('/', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const data = await getDashboard(req.query.days);
    return ok(res, data);
  } catch (error) {
    next(error);
  }
});

adminDashboardRouter.get('/summary', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const data = await getSummary();
    return ok(res, data);
  } catch (error) {
    next(error);
  }
});
