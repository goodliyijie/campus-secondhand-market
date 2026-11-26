import { query } from '../db/pool.js';
import { AppError, CODES, unauthorized, forbidden } from '../utils/errors.js';
import { verifyAccessToken } from '../modules/auth/session.js';
import { getUserById } from '../modules/auth/auth.service.js';

/**
 * 每次请求都回查账号状态：禁用不依赖 token 有效期（文档 3.1.2）
 */
export async function requireAuth(req, res, next) {
  try {
    const header = req.get('authorization') || '';
    if (!header.toLowerCase().startsWith('bearer ')) {
      throw unauthorized('请先登录');
    }
    const payload = verifyAccessToken(header.slice(7).trim());
    if (!payload?.uid) {
      throw unauthorized('登录状态已过期，请重新登录');
    }

    const user = await getUserById(payload.uid);
    if (!user) throw unauthorized('请先登录');
    if (user.status === 'disabled') {
      throw new AppError(403, CODES.ACCOUNT_DISABLED, '账号已被禁用，请联系管理员');
    }

    req.user = user;

    // 活跃度节流：30 分钟内只更新一次（文档 3.9.4，供僵尸商品治理使用）
    const stale =
      !user.last_active_at || Date.now() - new Date(user.last_active_at).getTime() > 30 * 60 * 1000;
    if (stale) {
      query(`UPDATE user SET last_active_at = NOW() WHERE id = ?`, [user.id]).catch(() => {});
    }

    next();
  } catch (error) {
    next(error);
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(unauthorized('请先登录'));
    if (!roles.includes(req.user.role)) {
      return next(forbidden(`需要 ${roles.join(' / ')} 权限`));
    }
    next();
  };
}
