import { CODES } from './errors.js';

/** 成功统一响应：{code, message, data, traceId} */
export function ok(res, data = null, message = 'ok') {
  return res.json({
    code: CODES.OK,
    message,
    data,
    traceId: res.locals.traceId
  });
}

/** 失败统一响应；subCode 同时放在 code 与 data.subCode，便于前端分支 */
export function fail(res, { status = 500, code = CODES.INTERNAL, message = '服务器开小差了', data = null }) {
  return res.status(status).json({
    code,
    message,
    data: { subCode: code, ...(data || {}) },
    traceId: res.locals.traceId
  });
}
