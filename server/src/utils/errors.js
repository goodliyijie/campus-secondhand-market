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
