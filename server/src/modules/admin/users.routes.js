import { Router } from 'express';
import { ok } from '../../utils/response.js';
import { AppError, CODES } from '../../utils/errors.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as service from './users.service.js';

/** 用户管理（仅 admin，挂载到 /api/admin/users） */
export const adminUserRouter = Router();
adminUserRouter.use(requireAuth, requireRole('admin'));

function parseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, CODES.INVALID_PARAMS, '用户 id 不合法');
  return id;
}

adminUserRouter.get('/', async (req, res, next) => {
  try {
    const data = await service.listUsers({
      keyword: String(req.query.keyword || '').trim().slice(0, 30),
      role: String(req.query.role || ''),
      status: String(req.query.status || ''),
      page: Math.max(1, Number(req.query.page) || 1),
      pageSize: Math.min(50, Math.max(1, Number(req.query.pageSize) || 20))
    });
    return ok(res, data);
  } catch (error) {
    next(error);
  }
});

adminUserRouter.patch('/:id/status', async (req, res, next) => {
  try {
    const data = await service.setUserStatus({
      adminId: req.user.id,
      userId: parseId(req.params.id),
      status: req.body?.status,
      ip: req.ip
    });
    return ok(res, data, data.status === 'disabled' ? '账号已禁用' : '账号已恢复');
  } catch (error) {
    next(error);
  }
});

adminUserRouter.patch('/:id/role', async (req, res, next) => {
  try {
    const data = await service.setUserRole({
      adminId: req.user.id,
      userId: parseId(req.params.id),
      role: req.body?.role,
      ip: req.ip
    });
    return ok(res, data, '角色已调整');
  } catch (error) {
    next(error);
  }
});

adminUserRouter.post('/:id/reset-password', async (req, res, next) => {
  try {
    const data = await service.resetPassword({
      adminId: req.user.id,
      userId: parseId(req.params.id),
      ip: req.ip
    });
    return ok(res, data, '密码已重置，请把临时密码告知本人');
  } catch (error) {
    next(error);
  }
});
