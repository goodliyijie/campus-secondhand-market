import 'dotenv/config';

const num = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const config = {
  env: process.env.NODE_ENV || 'development',
  port: num(process.env.PORT, 3000),
  apiPrefix: '/api',
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: num(process.env.DB_PORT, 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? 'root',
    database: process.env.DB_NAME || 'loulqing'
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'loulqing-dev-access-secret',
    accessTtl: process.env.JWT_ACCESS_TTL || '2h',
    issuer: 'loulqing'
  },
  refresh: {
    ttlDays: num(process.env.REFRESH_TTL_DAYS, 7),
    cookieName: process.env.REFRESH_COOKIE_NAME || 'lq_refresh',
    cookieSecure: (process.env.COOKIE_SECURE || 'false') === 'true'
  },
  login: {
    maxFailures: num(process.env.MAX_LOGIN_FAILURES, 5),
    lockMinutes: num(process.env.LOCK_MINUTES, 15)
  },
  // 角色登录后的默认落地页（文档 3.1.3 第 5 步）
  roleHome: {
    student: '/',
    auditor: '/admin/reports',
    admin: '/admin/dashboard'
  },
  // 允许直连后端的前端源（默认 Vite 开发服务器；生产按部署域名配置）
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
};
