// [AI-GENERATED] remove 控制器由 AI 生成。
import { ok } from '../../utils/response.js';
import { AppError } from '../../utils/errors.js';
import { validateItemInput, parseListQuery } from './item.validation.js';
import * as itemService from './item.service.js';

/** 字段校验不通过时，一次性返回全部字段错误，前端逐项标红 */
function assertValid(payload, errors) {
  if (Object.keys(errors).length) {
    throw new AppError(400, 1006, '参数校验未通过', { fields: errors });
  }
  return payload;
}

export async function list(req, res, next) {
  try {
    const params = parseListQuery(req.query);
    const data = await itemService.listItems(params, req.user || null);
    return ok(res, data);
  } catch (error) {
    next(error);
  }
}

export async function detail(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 1006, '商品 id 不合法');
    const data = await itemService.getItemDetail(id, req.user || null);
    return ok(res, data);
  } catch (error) {
    next(error);
  }
}

export async function create(req, res, next) {
  try {
    const { payload, errors } = validateItemInput(req.body || {});
    assertValid(payload, errors);
    const data = await itemService.createItem(req.user.id, payload);
    return ok(res, data, '已提交审核');
  } catch (error) {
    next(error);
  }
}

export async function update(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 1006, '商品 id 不合法');
    const { payload, errors } = validateItemInput(req.body || {}, { partial: true });
    assertValid(payload, errors);
    const data = await itemService.updateItem(req.user.id, id, payload);
    return ok(res, data, '已保存，等待重新审核');
  } catch (error) {
    next(error);
  }
}

export async function changeStatus(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 1006, '商品 id 不合法');
    const data = await itemService.changeStatus(req.user.id, id, req.body?.action);
    return ok(res, data, data.status === 'offline' ? '已下架' : '已提交重新审核');
  } catch (error) {
    next(error);
  }
}

// [AI-GENERATED] 商品删除接口
export async function remove(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 1006, '商品 id 不合法');
    const data = await itemService.deleteItem(req.user.id, id);
    return ok(res, data, '商品已删除');
  } catch (error) {
    next(error);
  }
}

export async function myItems(req, res, next) {
  try {
    const status = String(req.query.status || 'all');
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize) || 20));
    const data = await itemService.listMyItems(req.user.id, { status, page, pageSize });
    return ok(res, data);
  } catch (error) {
    next(error);
  }
}

export async function auditList(req, res, next) {
  try {
    const status = String(req.query.status || 'pending');
    const keyword = String(req.query.keyword || '').trim().slice(0, 30);
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize) || 20));
    const data = await itemService.listForAudit(req.user.id, { status, keyword, page, pageSize });
    return ok(res, data);
  } catch (error) {
    next(error);
  }
}

export async function audit(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 1006, '商品 id 不合法');
    const data = await itemService.auditItem(req.user.id, id, {
      action: req.body?.action,
      reason: req.body?.reason
    });
    return ok(res, data, data.status === 'on_sale' ? '已通过审核' : '已驳回');
  } catch (error) {
    next(error);
  }
}
