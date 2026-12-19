// [AI-GENERATED] 分类删除路由由 AI 生成。
import { Router } from 'express';
import { ok } from '../../utils/response.js';
import { AppError, CODES } from '../../utils/errors.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as service from './dict.service.js';

/** 字典维护（仅 admin，挂载到 /api/admin/dict） */
export const adminDictRouter = Router();
adminDictRouter.use(requireAuth, requireRole('admin'));

function parseId(raw, label = 'id') {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, CODES.INVALID_PARAMS, `${label} 不合法`);
  return id;
}

// ---------------- 分类 ----------------
adminDictRouter.get('/categories', async (req, res, next) => {
  try {
    return ok(res, await service.listCategories());
  } catch (error) {
    next(error);
  }
});

adminDictRouter.post('/categories', async (req, res, next) => {
  try {
    const data = await service.createCategory({
      adminId: req.user.id,
      name: req.body?.name,
      parentId: req.body?.parentId ? Number(req.body.parentId) : null,
      sort: req.body?.sort,
      ip: req.ip
    });
    return ok(res, data, '分类已新增');
  } catch (error) {
    next(error);
  }
});

adminDictRouter.patch('/categories/:id', async (req, res, next) => {
  try {
    const data = await service.updateCategory({
      adminId: req.user.id,
      categoryId: parseId(req.params.id, '分类 id'),
      name: req.body?.name,
      sort: req.body?.sort,
      status: req.body?.status,
      ip: req.ip
    });
    return ok(res, data, '分类已更新');
  } catch (error) {
    next(error);
  }
});

// [AI-GENERATED] 分类删除接口
adminDictRouter.delete('/categories/:id', async (req, res, next) => {
  try {
    const data = await service.deleteCategory({
      adminId: req.user.id,
      categoryId: parseId(req.params.id, '分类 id'),
      ip: req.ip
    });
    return ok(res, data, '分类已删除');
  } catch (error) {
    next(error);
  }
});

// ---------------- 标签 ----------------
adminDictRouter.get('/tags', async (req, res, next) => {
  try {
    return ok(res, await service.listTags(String(req.query.scope || '')));
  } catch (error) {
    next(error);
  }
});

adminDictRouter.post('/tags', async (req, res, next) => {
  try {
    const data = await service.createTag({
      adminId: req.user.id,
      name: req.body?.name,
      scope: req.body?.scope,
      sort: req.body?.sort,
      ip: req.ip
    });
    return ok(res, data, '标签已新增');
  } catch (error) {
    next(error);
  }
});

adminDictRouter.patch('/tags/:id', async (req, res, next) => {
  try {
    const data = await service.updateTag({
      adminId: req.user.id,
      tagId: parseId(req.params.id, '标签 id'),
      name: req.body?.name,
      sort: req.body?.sort,
      status: req.body?.status,
      ip: req.ip
    });
    return ok(res, data, '标签已更新');
  } catch (error) {
    next(error);
  }
});

// ---------------- 点位 ----------------
adminDictRouter.get('/locations', async (req, res, next) => {
  try {
    return ok(res, await service.listLocations(String(req.query.type || '')));
  } catch (error) {
    next(error);
  }
});

adminDictRouter.post('/locations', async (req, res, next) => {
  try {
    const data = await service.createLocation({
      adminId: req.user.id,
      name: req.body?.name,
      type: req.body?.type,
      building: req.body?.building,
      detail: req.body?.detail,
      openHours: req.body?.openHours,
      sort: req.body?.sort,
      ip: req.ip
    });
    return ok(res, data, '点位已新增');
  } catch (error) {
    next(error);
  }
});

adminDictRouter.patch('/locations/:id', async (req, res, next) => {
  try {
    const data = await service.updateLocation({
      adminId: req.user.id,
      locationId: parseId(req.params.id, '点位 id'),
      name: req.body?.name,
      building: req.body?.building,
      detail: req.body?.detail,
      openHours: req.body?.openHours,
      sort: req.body?.sort,
      status: req.body?.status,
      ip: req.ip
    });
    return ok(res, data, '点位已更新');
  } catch (error) {
    next(error);
  }
});
