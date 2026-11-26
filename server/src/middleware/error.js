import { fail } from '../utils/response.js';
import { AppError, CODES } from '../utils/errors.js';

/** 404：未匹配到任何路由 */
export function notFound(req, res) {
  return fail(res, {
    status: 404,
    code: CODES.NOT_FOUND,
    message: `接口不存在：${req.method} ${req.originalUrl}`
  });
}

/** 统一错误出口：AppError 走业务码，其余按 500 兜底 */
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err instanceof AppError) {
    return fail(res, {
      status: err.status,
      code: err.code,
      message: err.message,
      data: err.data
    });
  }

  if (err?.type === 'entity.parse.failed') {
    return fail(res, { status: 400, code: CODES.INVALID_PARAMS, message: '请求体不是合法 JSON' });
  }

  if (err?.type === 'entity.too.large') {
    return fail(res, { status: 413, code: CODES.INVALID_PARAMS, message: '请求体过大' });
  }

  console.error('[error]', res.locals.traceId, err);
  return fail(res, { status: 500, code: CODES.INTERNAL, message: '服务器开小差了，请稍后再试' });
}
