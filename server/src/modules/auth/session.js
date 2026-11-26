import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../../config/index.js';
import { query, queryOne } from '../../db/pool.js';

/** refresh token 只存哈希（user_session.refresh_token_hash，CHAR(64)） */
export const hashToken = (raw) => crypto.createHash('sha256').update(raw).digest('hex');

/** 6 位数字交割码随机源（登录模块暂未使用，后续 F5 复用） */
export const randomDigits = (length = 6) =>
  Array.from({ length }, () => crypto.randomInt(0, 10)).join('');

export function signAccessToken(user) {
  return jwt.sign(
    { uid: Number(user.id), role: user.role, studentNo: user.student_no },
    config.jwt.accessSecret,
    { expiresIn: config.jwt.accessTtl, issuer: config.jwt.issuer, subject: String(user.id) }
  );
}

/** 返回 payload，失败返回 null（过期、签名错误统一按未登录处理） */
export function verifyAccessToken(token) {
  try {
    return jwt.verify(token, config.jwt.accessSecret, { issuer: config.jwt.issuer });
  } catch {
    return null;
  }
}

export const generateRefreshToken = () => crypto.randomBytes(48).toString('hex');

export function accessTokenSeconds() {
  const ttl = String(config.jwt.accessTtl);
  const match = /^(\d+)([smhd])$/i.exec(ttl);
  if (!match) return 7200;
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const factor = { s: 1, m: 60, h: 3600, d: 86400 }[unit];
  return value * factor;
}

export async function createSession(userId, rawRefreshToken, { ip, userAgent } = {}) {
  const expiresAt = new Date(Date.now() + config.refresh.ttlDays * 86400 * 1000);
  const rows = await query(
    `INSERT INTO user_session (user_id, refresh_token_hash, user_agent, ip, expires_at)
     VALUES (?, ?, ?, ?, ?)`,
    [userId, hashToken(rawRefreshToken), (userAgent || '').slice(0, 255) || null, (ip || '').slice(0, 45) || null, expiresAt]
  );
  return { id: Number(rows.insertId), expiresAt };
}

/** 查找有效会话：未撤销且未过期 */
export async function findActiveSession(rawRefreshToken) {
  if (!rawRefreshToken) return null;
  const session = await queryOne(
    `SELECT id, user_id, expires_at, revoked_at
       FROM user_session
      WHERE refresh_token_hash = ?`,
    [hashToken(rawRefreshToken)]
  );
  if (!session) return null;
  if (session.revoked_at) return null;
  if (new Date(session.expires_at).getTime() <= Date.now()) return null;
  return session;
}

export async function revokeSessionsByUser(userId) {
  const result = await query(
    `UPDATE user_session SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL`,
    [userId]
  );
  return result.affectedRows;
}

export function setRefreshCookie(res, rawToken) {
  res.cookie(config.refresh.cookieName, rawToken, {
    httpOnly: true, // 长效凭证禁止脚本读取（文档 3.1.5）
    sameSite: 'lax',
    secure: config.refresh.cookieSecure,
    path: '/api/auth',
    maxAge: config.refresh.ttlDays * 86400 * 1000
  });
}

export function clearRefreshCookie(res) {
  res.clearCookie(config.refresh.cookieName, { path: '/api/auth' });
}
