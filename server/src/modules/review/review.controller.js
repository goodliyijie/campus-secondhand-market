import { ok } from '../../utils/response.js';
import { AppError, CODES } from '../../utils/errors.js';
import * as reviewService from './review.service.js';

function parseId(raw, label = 'id') {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, CODES.INVALID_PARAMS, `${label} 不合法`);
  return id;
}

export async function create(req, res, next) {
  try {
    const orderId = parseId(req.params.orderId, '订单 id');
    const data = await reviewService.createReview(req.user.id, orderId, req.body || {});
    return ok(res, data, '评价已提交');
  } catch (error) {
    next(error);
  }
}

export async function listByUser(req, res, next) {
  try {
    const userId = parseId(req.params.id, '用户 id');
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize) || 10));
    const data = await reviewService.listUserReviews(userId, { page, pageSize });
    return ok(res, data);
  } catch (error) {
    next(error);
  }
}

export async function myCredit(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize) || 20));
    const data = await reviewService.getMyCredit(req.user.id, { page, pageSize });
    return ok(res, data);
  } catch (error) {
    next(error);
  }
}
