/**
 * 统一业务错误码（文档 4.7：code=0 成功，失败时 data 中携带 subCode）。
 * 1xxx 认证类，与文档 4.2 的子码口径保持一致。
 */
export const CODES = {
  OK: 0,
  // 认证类
  ROSTER_MISMATCH: 1001, // 422 学号不在名单 / 姓名不匹配
  BAD_CREDENTIALS: 1002, // 401 学号或密码错误（不暴露账号是否存在）
  ACCOUNT_LOCKED: 1003, // 429 连续失败达上限，返回锁定剩余秒数
  ACCOUNT_DISABLED: 1004, // 403 账号被禁用
  SESSION_INVALID: 1005, // 401 refresh 失效 / 已撤销
  INVALID_PARAMS: 1006, // 400 参数格式错误（字段级）
  STUDENT_NO_TAKEN: 1007, // 409 学号已被注册
  WEAK_PASSWORD: 1008, // 400 密码强度不足
  UNAUTHORIZED: 1009, // 401 未登录 / access 无效
  FORBIDDEN: 1010, // 403 无权限
  NOT_FOUND: 1011, // 404 资源不存在
  RATE_LIMITED: 1012, // 429 触发限流（登录/注册按 IP）

  // 商品类（2xxx，对应文档 3.2 / 3.3 / 4.3）
  ITEM_NOT_FOUND: 2001, // 404 商品不存在
  ITEM_FORBIDDEN: 2002, // 403 非本人 / 审核员回避
  ITEM_STATUS_CONFLICT: 2003, // 409 当前状态不允许该操作
  ITEM_RULE_VIOLATION: 2004, // 422 业务规则不满足（大件、标签等）
  ITEM_TAG_LIMIT: 2005, // 422 标签超过 3 个
  ITEM_IMAGE_LIMIT: 2006, // 422 图片不在 1–6 张
  ITEM_HAS_ORDER: 2007, // 409 存在在途订单，禁止下架
  ITEM_AUDIT_CONFLICT: 2008, // 409 已被其他审核员处理

  // 订单类（3xxx，对应文档 3.4 / 4.4）
  ORDER_NOT_FOUND: 3001, // 404 订单不存在
  ORDER_FORBIDDEN: 3002, // 403 非订单参与方
  ORDER_STATUS_CONFLICT: 3003, // 409 当前状态不允许该操作
  ORDER_ITEM_UNAVAILABLE: 3004, // 409 商品已被预订 / 已售出
  ORDER_DELIVERY_INVALID: 3005, // 422 交割方式或点位不匹配
  ORDER_SELLER_INACTIVE: 3006, // 422 卖家长期未上线
  ORDER_LIMIT: 3007, // 429 未支付订单过多
  PAY_SIGN_INVALID: 3008, // 400 支付回调签名/金额不合法

  INTERNAL: 5000
};

export class AppError extends Error {
  constructor(status, code, message, data = {}) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export const badRequest = (message, data) => new AppError(400, CODES.INVALID_PARAMS, message, data);
export const unauthorized = (message = '请先登录', data) =>
  new AppError(401, CODES.UNAUTHORIZED, message, data);
export const forbidden = (message = '没有操作权限', data) =>
  new AppError(403, CODES.FORBIDDEN, message, data);
