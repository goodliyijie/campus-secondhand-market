import bcrypt from 'bcryptjs';
import { config } from '../../config/index.js';
import { query, queryOne, withTransaction } from '../../db/pool.js';
import { AppError, CODES } from '../../utils/errors.js';
import {
  validateStudentNo,
  validateLoginPassword,
  validateStrongPassword,
  validateRealName,
  validateNickname,
  validateBuilding,
  enrollmentYearFromStudentNo
} from '../../utils/validation.js';
import {
  hashToken,
  signAccessToken,
  generateRefreshToken,
  createSession,
  findActiveSession,
  revokeSessionsByUser,
  accessTokenSeconds
} from './session.js';

const BCRYPT_COST = 10; // schema.sql：bcrypt，cost=10

/** 账号不存在时也走一次 bcrypt 比对，避免用响应时间探测账号是否存在 */
const DUMMY_HASH = bcrypt.hashSync('lq-dummy-password-for-timing', BCRYPT_COST);

const USER_FIELDS = `id, student_no, password_hash, must_change_password, real_name, college, class_name,
  enrollment_year, building, nickname, avatar, role, status, credit_score, rating_bayes, rating_count,
  completed_orders, failed_login_count, locked_until, last_login_at, last_active_at`;

export function toUserDTO(row) {
  return {
    id: Number(row.id),
    studentNo: row.student_no,
    realName: row.real_name,
    nickname: row.nickname,
    avatar: row.avatar,
    role: row.role,
    status: row.status,
    college: row.college,
    className: row.class_name,
    enrollmentYear: row.enrollment_year,
    building: row.building,
    creditScore: row.credit_score,
    ratingBayes: Number(row.rating_bayes),
    ratingCount: row.rating_count,
    completedOrders: row.completed_orders,
    mustChangePassword: row.must_change_password === 1,
    lastLoginAt: row.last_login_at
  };
}

export async function getUserById(id) {
  return queryOne(`SELECT ${USER_FIELDS} FROM user WHERE id = ?`, [id]);
}

/** 校验请求体字段，返回 {errors, values} */
function collectErrors(entries) {
  const errors = {};
  for (const [field, message] of entries) {
    if (message) errors[field] = message;
  }
  return errors;
}

export async function login({ studentNo, password, ip, userAgent }) {
  const rawStudentNo = typeof studentNo === 'string' ? studentNo.trim() : '';
  const errors = collectErrors([
    ['studentNo', validateStudentNo(rawStudentNo)],
    ['password', validateLoginPassword(password)]
  ]);
  if (Object.keys(errors).length) {
    throw new AppError(400, CODES.INVALID_PARAMS, '学号或密码格式不正确', { fields: errors });
  }

  const user = await queryOne(`SELECT ${USER_FIELDS} FROM user WHERE student_no = ?`, [rawStudentNo]);

  // 1) 锁定判断优先：锁定期间即使密码正确也直接拒绝（文档 3.1.2）
  if (user?.locked_until) {
    const remainingMs = new Date(user.locked_until).getTime() - Date.now();
    if (remainingMs > 0) {
      throw new AppError(429, CODES.ACCOUNT_LOCKED, '连续登录失败次数过多，账号已临时锁定', {
        remainingSeconds: Math.ceil(remainingMs / 1000),
        lockedUntil: user.locked_until
      });
    }
  }

  // 2) 密码校验（账号不存在时同样消耗一次 bcrypt，提示统一）
  const passwordOk = await bcrypt.compare(String(password), user ? user.password_hash : DUMMY_HASH);

  if (!user || !passwordOk) {
    if (user) await registerFailure(user);
    throw new AppError(401, CODES.BAD_CREDENTIALS, '学号或密码错误');
  }

  // 3) 密码正确后才判断禁用，避免向错误密码者暴露账号状态
  if (user.status === 'disabled') {
    throw new AppError(403, CODES.ACCOUNT_DISABLED, '账号已被禁用，请联系管理员', {
      status: 'disabled'
    });
  }

  // 4) 签发双令牌 + 写入 user_session
  const accessToken = signAccessToken(user);
  const refreshToken = generateRefreshToken();
  await createSession(user.id, refreshToken, { ip, userAgent });

  // 5) 清零失败计数、更新登录时间与活跃时间
  await query(
    `UPDATE user
        SET failed_login_count = 0, locked_until = NULL,
            last_login_at = NOW(), last_active_at = NOW()
      WHERE id = ?`,
    [user.id]
  );

  const fresh = await getUserById(user.id);

  return {
    accessToken,
    refreshToken,
    expiresIn: accessTokenSeconds(),
    user: toUserDTO(fresh),
    homePath: config.roleHome[user.role] || '/'
  };
}

/** 失败计数 +1；达到上限立即锁定并改返回 429（文档 4.2.1） */
async function registerFailure(user) {
  const nextCount = Number(user.failed_login_count) + 1;
  if (nextCount >= config.login.maxFailures) {
    const lockedUntil = new Date(Date.now() + config.login.lockMinutes * 60 * 1000);
    await query(
      `UPDATE user SET failed_login_count = ?, locked_until = ? WHERE id = ?`,
      [nextCount, lockedUntil, user.id]
    );
    throw new AppError(429, CODES.ACCOUNT_LOCKED, '连续登录失败次数过多，账号已临时锁定', {
      remainingSeconds: config.login.lockMinutes * 60,
      lockedUntil,
      attemptsLeft: 0
    });
  }
  await query(`UPDATE user SET failed_login_count = ? WHERE id = ?`, [nextCount, user.id]);
  throw new AppError(401, CODES.BAD_CREDENTIALS, '学号或密码错误', {
    attemptsLeft: config.login.maxFailures - nextCount
  });
}

export async function register({ studentNo, realName, password, building, nickname }) {
  const rawStudentNo = typeof studentNo === 'string' ? studentNo.trim() : '';
  const rawRealName = typeof realName === 'string' ? realName.trim() : '';
  const errors = collectErrors([
    ['studentNo', validateStudentNo(rawStudentNo)],
    ['realName', validateRealName(rawRealName)],
    ['password', validateStrongPassword(password)],
    ['building', validateBuilding(building)],
    ['nickname', validateNickname(nickname)]
  ]);
  if (Object.keys(errors).length) {
    const badPassword = Boolean(errors.password);
    throw new AppError(
      400,
      badPassword ? CODES.WEAK_PASSWORD : CODES.INVALID_PARAMS,
      badPassword ? '密码强度不足' : '表单校验未通过',
      { fields: errors }
    );
  }

  // 注册闸门：学号 + 真实姓名必须与班级名单完全匹配
  const roster = await queryOne(
    `SELECT student_no, real_name, college, class_name, enrollment_year
       FROM student_roster WHERE student_no = ?`,
    [rawStudentNo]
  );
  if (!roster) {
    throw new AppError(422, CODES.ROSTER_MISMATCH, '该学号不在班级名单中，请联系辅导员核对', {
      field: 'studentNo'
    });
  }
  if (String(roster.real_name).trim() !== rawRealName) {
    throw new AppError(422, CODES.ROSTER_MISMATCH, '真实姓名与班级名单不一致', { field: 'realName' });
  }

  const existing = await queryOne(`SELECT id FROM user WHERE student_no = ?`, [rawStudentNo]);
  if (existing) {
    throw new AppError(409, CODES.STUDENT_NO_TAKEN, '该学号已注册，请直接登录');
  }

  const passwordHash = await bcrypt.hash(String(password), BCRYPT_COST);
  const enrollmentYear = roster.enrollment_year || enrollmentYearFromStudentNo(rawStudentNo);

  const result = await query(
    `INSERT INTO user
       (student_no, password_hash, must_change_password, real_name, college, class_name,
        enrollment_year, building, nickname, role, status, credit_score)
     VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, 'student', 'active', 100)`,
    [
      rawStudentNo,
      passwordHash,
      rawRealName,
      roster.college || null,
      roster.class_name || null,
      enrollmentYear,
      (building || '').trim() || null,
      (nickname || '').trim() || rawRealName // 注册表单不采集昵称，默认用真实姓名
    ]
  );

  const created = await queryOne(`SELECT id, created_at FROM user WHERE id = ?`, [result.insertId]);
  return { userId: Number(created.id), createdAt: created.created_at };
}

/** 用 refresh Cookie 换新 access token，并轮换 refresh（旧会话立即失效） */
export async function refresh({ refreshToken, ip, userAgent }) {
  const session = await findActiveSession(refreshToken);
  if (!session) {
    throw new AppError(401, CODES.SESSION_INVALID, '登录状态已失效，请重新登录');
  }

  const user = await getUserById(session.user_id);
  if (!user) {
    throw new AppError(401, CODES.SESSION_INVALID, '登录状态已失效，请重新登录');
  }
  if (user.status === 'disabled') {
    await revokeSessionsByUser(user.id);
    throw new AppError(403, CODES.ACCOUNT_DISABLED, '账号已被禁用，请联系管理员');
  }

  const newRawToken = generateRefreshToken();
  const newExpiresAt = new Date(Date.now() + config.refresh.ttlDays * 86400 * 1000);

  // 轮换：旧会话撤销 + 新会话写入，同一事务；并发刷新时只有一个成功
  await withTransaction(async (conn) => {
    const [revoked] = await conn.query(
      `UPDATE user_session SET revoked_at = NOW() WHERE id = ? AND revoked_at IS NULL`,
      [session.id]
    );
    if (revoked.affectedRows === 0) {
      throw new AppError(401, CODES.SESSION_INVALID, '登录状态已失效，请重新登录');
    }
    await conn.query(
      `INSERT INTO user_session (user_id, refresh_token_hash, user_agent, ip, expires_at)
       VALUES (?, ?, ?, ?, ?)`,
      [
        user.id,
        hashToken(newRawToken),
        (userAgent || '').slice(0, 255) || null,
        (ip || '').slice(0, 45) || null,
        newExpiresAt
      ]
    );
  });

  return {
    accessToken: signAccessToken(user),
    refreshToken: newRawToken,
    expiresIn: accessTokenSeconds(),
    user: toUserDTO(user)
  };
}

export async function logout({ refreshToken }) {
  if (!refreshToken) return { revoked: 0 };
  const result = await query(
    `UPDATE user_session SET revoked_at = NOW()
      WHERE refresh_token_hash = ? AND revoked_at IS NULL`,
    [hashToken(refreshToken)]
  );
  return { revoked: result.affectedRows };
}

export async function me(userId) {
  const user = await getUserById(userId);
  if (!user) throw new AppError(401, CODES.UNAUTHORIZED, '请先登录');
  return toUserDTO(user);
}

/** 修改密码：校验旧密码 → 更新哈希 → 撤销全部会话（文档 3.1.5） */
export async function changePassword({ userId, oldPassword, newPassword }) {
  const errors = collectErrors([['oldPassword', validateLoginPassword(oldPassword)]]);
  const newPasswordError = validateStrongPassword(newPassword);
  if (newPasswordError) errors.newPassword = newPasswordError;
  if (Object.keys(errors).length) {
    throw new AppError(400, CODES.WEAK_PASSWORD, '密码格式不正确', { fields: errors });
  }
  if (oldPassword === newPassword) {
    throw new AppError(422, CODES.INVALID_PARAMS, '新密码不能与当前密码相同', {
      field: 'newPassword'
    });
  }

  const user = await getUserById(userId);
  if (!user) throw new AppError(401, CODES.UNAUTHORIZED, '请先登录');

  const ok = await bcrypt.compare(String(oldPassword), user.password_hash);
  if (!ok) {
    throw new AppError(401, CODES.BAD_CREDENTIALS, '当前密码不正确', { field: 'oldPassword' });
  }

  const passwordHash = await bcrypt.hash(String(newPassword), BCRYPT_COST);
  const revokedSessions = await withTransaction(async (conn) => {
    await conn.query(
      `UPDATE user SET password_hash = ?, must_change_password = 0 WHERE id = ?`,
      [passwordHash, user.id]
    );
    const [result] = await conn.query(
      `UPDATE user_session SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL`,
      [user.id]
    );
    return result.affectedRows;
  });

  return { revokedSessions };
}
