import { Router } from 'express';
import { ok } from '../../utils/response.js';
import { AppError, CODES } from '../../utils/errors.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as service from './report.service.js';

function parseId(raw, label = 'id') {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, CODES.INVALID_PARAMS, `${label} 不合法`);
  return id;
}

/** 举报提交（挂载到 /api/reports） */
export const reportRouter = Router();
reportRouter.post('/', requireAuth, async (req, res, next) => {
  try {
    const data = await service.createReport(req.user, req.body || {});
    return ok(res, data, '举报已提交，审核员会尽快处理');
  } catch (error) {
    next(error);
  }
});

/** 我的举报（挂载到 /api/me/reports） */
export const meReportRouter = Router();
meReportRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await service.listMyReports(req.user.id, {
      page: Math.max(1, Number(req.query.page) || 1),
      pageSize: Math.min(50, Math.max(1, Number(req.query.pageSize) || 10))
    });
    return ok(res, data);
  } catch (error) {
    next(error);
  }
});

/** 审核队列与处置（挂载到 /api/admin/reports） */
export const adminReportRouter = Router();
adminReportRouter.use(requireAuth, requireRole('auditor', 'admin'));

adminReportRouter.get('/', async (req, res, next) => {
  try {
    const status = ['pending', 'accepted', 'rejected'].includes(req.query.status) ? req.query.status : 'pending';
    const data = await service.listForAudit(req.user.id, {
      status,
      page: Math.max(1, Number(req.query.page) || 1),
      pageSize: Math.min(50, Math.max(1, Number(req.query.pageSize) || 20))
    });
    return ok(res, data);
  } catch (error) {
    next(error);
  }
});

adminReportRouter.patch('/:id/handle', async (req, res, next) => {
  try {
    const data = await service.handleReport(req.user.id, parseId(req.params.id, '举报 id'), {
      action: req.body?.action,
      remark: req.body?.remark
    });
    return ok(res, data, data.status === 'accepted' ? '举报成立，已处置' : '举报已驳回');
  } catch (error) {
    next(error);
  }
});
