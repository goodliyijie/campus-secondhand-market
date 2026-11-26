import crypto from 'node:crypto';

/** 每个请求一个 traceId，响应头与响应体都带上，便于排障（文档 4.7） */
export function traceMiddleware(req, res, next) {
  const traceId = crypto.randomUUID();
  res.locals.traceId = traceId;
  res.setHeader('x-trace-id', traceId);
  next();
}

export function requestLogger(req, res, next) {
  const startedAt = Date.now();
  res.on('finish', () => {
    if (process.env.NODE_ENV === 'test') return;
    const ms = Date.now() - startedAt;
    console.log(
      `${new Date().toISOString()} ${req.method} ${req.originalUrl} ${res.statusCode} ${ms}ms trace=${res.locals.traceId}`
    );
  });
  next();
}
