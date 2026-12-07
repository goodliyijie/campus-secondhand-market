import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { fail } from '../../utils/response.js';
import { CODES } from '../../utils/errors.js';
import { requireAuth } from '../../middleware/auth.js';
import * as controller from './auth.controller.js';

const limiter = (windowMs, limit, message) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res) =>
      fail(res, {
        status: 429,
        code: CODES.RATE_LIMITED,
        message,
        data: { retryAfterSeconds: Math.ceil(windowMs / 1000) }
      })
  });

// 登录/注册按 IP 维度限流；账号维度由 user.failed_login_count 锁定兜底
// 阈值可通过环境变量调整：测试或本地联调时放宽，生产保持默认
const LOGIN_RATE_LIMIT = Number(process.env.LOGIN_RATE_LIMIT || 30);
const REGISTER_RATE_LIMIT = Number(process.env.REGISTER_RATE_LIMIT || 20);
const loginLimiter = limiter(10 * 60 * 1000, LOGIN_RATE_LIMIT, '请求过于频繁，请稍后再试');
const registerLimiter = limiter(60 * 60 * 1000, REGISTER_RATE_LIMIT, '注册请求过于频繁，请稍后再试');

const router = Router();

router.post('/login', loginLimiter, controller.login);
router.post('/register', registerLimiter, controller.register);
router.post('/refresh', controller.refresh);
router.post('/logout', controller.logout);
router.get('/me', requireAuth, controller.me);
router.patch('/password', requireAuth, controller.changePassword);

export default router;
