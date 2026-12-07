import crypto from 'node:crypto';
import { query, queryOne, withTransaction } from '../../db/pool.js';
import { AppError, CODES } from '../../utils/errors.js';
import bcrypt from 'bcryptjs';

const ROLES = ['student', 'auditor', 'admin'];

function toUser(row) {
  return {
    id: row.id,
    studentNo: row.student_no,
    realName: row.real_name,
    nickname: row.nickname,
    role: row.role,
    status: row.status,
    creditScore: row.credit_score,
    rating: Number(row.rating_bayes),
    ratingCount: row.rating_count,
    completedOrders: row.completed_orders,
    building: row.building,
    lastActiveAt: row.last_active_at,
    createdAt: row.created_at
  };
}

/** 后台写入审计日志（文档 5.6：所有管理动作可追溯） */
async function writeAudit(conn, { adminId, targetId, action, before, after, remark, ip }) {
  await conn.query(
    `INSERT INTO audit_log (admin_id, target_type, target_id, action, before_value, after_value, remark, ip)
     VALUES (?, 'user', ?, ?, ?, ?, ?, ?)`,
    [adminId, targetId, action, before ?? null, after ?? null, remark ?? null, ip ?? null]
  );
}

/** 用户列表：学号/昵称搜索 + 角色/状态筛选 */
export async function listUsers({ keyword = '', role = '', status = '', page = 1, pageSize = 20 } = {}) {
  const where = ['1 = 1'];
  const args = [];

  if (keyword) {
    where.push('(student_no LIKE ? OR nickname LIKE ? OR real_name LIKE ?)');
    const like = `%${keyword}%`;
    args.push(like, like, like);
  }
  if (ROLES.includes(role)) {
    where.push('role = ?');
    args.push(role);
  }
  if (status === 'active' || status === 'disabled') {
    where.push('status = ?');
    args.push(status);
  }

  const whereSql = `WHERE ${where.join(' AND ')}`;
  const rows = await query(
    `SELECT id, student_no, real_name, nickname, role, status, credit_score,
            rating_bayes, rating_count, completed_orders, building, last_active_at, created_at
       FROM user ${whereSql}
      ORDER BY created_at DESC, id DESC
      LIMIT ? OFFSET ?`,
    [...args, pageSize, (page - 1) * pageSize]
  );
  const [row] = await query(`SELECT COUNT(*) AS total FROM user ${whereSql}`, args);

  return { list: rows.map(toUser), total: Number(row.total), page, pageSize };
}

/** 禁用 / 启用账号：禁用后撤销全部会话，token 立即失效 */
export async function setUserStatus({ adminId, userId, status, ip }) {
  if (!['active', 'disabled'].includes(status)) {
    throw new AppError(400, CODES.INVALID_PARAMS, 'status 只能是 active 或 disabled');
  }
  const user = await queryOne('SELECT id, role, status, student_no FROM user WHERE id = ?', [userId]);
  if (!user) throw new AppError(404, CODES.NOT_FOUND, '用户不存在');
  if (userId === adminId) throw new AppError(422, CODES.FORBIDDEN, '不能修改自己的账号状态');
  if (user.role === 'admin') throw new AppError(422, CODES.FORBIDDEN, '不能禁用管理员账号');
  if (user.status === status) return { userId, status };

  await withTransaction(async (conn) => {
    await conn.query('UPDATE user SET status = ? WHERE id = ?', [status, userId]);
    if (status === 'disabled') {
      await conn.query('UPDATE user_session SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL', [
        userId
      ]);
    }
    await writeAudit(conn, {
      adminId,
      targetId: userId,
      action: status === 'disabled' ? 'disable' : 'enable',
      before: user.status,
      after: status,
      remark: status === 'disabled' ? '后台禁用账号' : '后台恢复账号',
      ip
    });
  });

  return { userId, status };
}

/** 调整角色：仅允许 student / auditor，管理员角色不可改 */
export async function setUserRole({ adminId, userId, role, ip }) {
  if (!['student', 'auditor'].includes(role)) {
    throw new AppError(422, CODES.FORBIDDEN, '只能设置为学生或审核员（管理员角色不可通过此接口授予）');
  }
  const user = await queryOne('SELECT id, role, status FROM user WHERE id = ?', [userId]);
  if (!user) throw new AppError(404, CODES.NOT_FOUND, '用户不存在');
  if (userId === adminId) throw new AppError(422, CODES.FORBIDDEN, '不能修改自己的角色');
  if (user.role === 'admin') throw new AppError(422, CODES.FORBIDDEN, '不能修改管理员角色');
  if (user.role === role) return { userId, role };

  await withTransaction(async (conn) => {
    await conn.query('UPDATE user SET role = ? WHERE id = ?', [role, userId]);
    // 角色变更后强制重新登录（文档 3.1.6）
    await conn.query('UPDATE user_session SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL', [userId]);
    await writeAudit(conn, {
      adminId,
      targetId: userId,
      action: 'role_change',
      before: user.role,
      after: role,
      remark: '后台调整角色',
      ip
    });
  });

  return { userId, role };
}

/** 重置密码：生成临时密码，强制下次登录改密 */
export async function resetPassword({ adminId, userId, ip }) {
  const user = await queryOne('SELECT id, role FROM user WHERE id = ?', [userId]);
  if (!user) throw new AppError(404, CODES.NOT_FOUND, '用户不存在');
  if (user.role === 'admin') throw new AppError(422, CODES.FORBIDDEN, '不能重置管理员密码');

  const temp = `Lq@${crypto.randomInt(100000, 999999)}`;
  const hash = await bcrypt.hash(temp, 10);

  await withTransaction(async (conn) => {
    await conn.query('UPDATE user SET password_hash = ?, must_change_password = 1 WHERE id = ?', [hash, userId]);
    await conn.query('UPDATE user_session SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL', [userId]);
    await writeAudit(conn, {
      adminId,
      targetId: userId,
      action: 'reset_password',
      after: 'must_change_password=1',
      remark: '后台重置密码',
      ip
    });
  });

  return { userId, tempPassword: temp, mustChangePassword: true };
}
