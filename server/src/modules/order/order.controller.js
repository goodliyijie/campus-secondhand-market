import { ok } from '../../utils/response.js';
import { AppError, CODES } from '../../utils/errors.js';
import { validateCreateOrder, parseOrderListQuery } from './order.validation.js';
import * as orderService from './order.service.js';

function assertValid(errors) {
  if (Object.keys(errors).length) {
    throw new AppError(400, CODES.INVALID_PARAMS, '参数校验未通过', { fields: errors });
  }
}

function parseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, CODES.INVALID_PARAMS, '订单 id 不合法');
  return id;
}

export async function create(req, res, next) {
  try {
    const { payload, errors } = validateCreateOrder(req.body || {});
    assertValid(errors);
    const data = await orderService.createOrder(req.user, payload);
    return ok(res, data, '预约成功，请在 15 分钟内完成支付');
  } catch (error) {
    next(error);
  }
}

export async function pay(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const data = await orderService.payOrder(req.user.id, id, req.body?.channel);
    return ok(res, data, '已创建支付单');
  } catch (error) {
    next(error);
  }
}

/** 模拟网关回调：不经过 JWT，靠签名与金额校验 */
export async function callback(req, res, next) {
  try {
    const data = await orderService.handlePayCallback(req.body || {});
    return ok(res, data, data.duplicated ? '重复回调已忽略' : '支付成功');
  } catch (error) {
    next(error);
  }
}

export async function detail(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const data = await orderService.getOrder(id, req.user);
    return ok(res, data);
  } catch (error) {
    next(error);
  }
}

export async function myOrders(req, res, next) {
  try {
    const query = parseOrderListQuery(req.query);
    const data = await orderService.listMyOrders(req.user.id, query);
    return ok(res, data);
  } catch (error) {
    next(error);
  }
}

export async function cancel(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const data = await orderService.cancelOrder(req.user.id, id, req.body?.reason);
    return ok(res, data, data.status === 'cancelled' ? '订单已取消' : '订单已退款');
  } catch (error) {
    next(error);
  }
}
export async function confirm(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const data = await orderService.confirmOrder(req.user.id, id);
    return ok(res, data, '已确认接单，交割码已生成');
  } catch (error) {
    next(error);
  }
}

export async function deliver(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const data = await orderService.deliverOrder(req.user.id, id, {
      photoUrl: req.body?.photoUrl,
      reuseLastPhoto: req.body?.reuseLastPhoto === true
    });
    return ok(res, data, '已标记投递，买家可凭码取件');
  } catch (error) {
    next(error);
  }
}

export async function complete(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const data = await orderService.completeOrder(req.user.id, id, req.body?.tradeCode);
    return ok(res, data, '交割完成');
  } catch (error) {
    next(error);
  }
}