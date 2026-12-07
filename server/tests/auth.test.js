/**
 * 认证模块接口测试（F1 / 文档 4.2）
 * 前置：后端已在 http://127.0.0.1:3000 运行，数据库已初始化
 * 运行：npm run test:auth
 */
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import 'dotenv/config';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const API = `${BASE}/api`;
const TEST_STUDENT_NO = '20261201999';
const TEST_REAL_NAME = '测试生';
const TEST_PASSWORD = 'Test@12345';

let conn;

async function api(path, { method = 'GET', body, token, cookie } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  if (cookie) headers.cookie = cookie;

  const res = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });

  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }

  const rawSetCookie = res.headers.get('set-cookie') || '';
  const refreshCookie = /lq_refresh=([^;]+)/.exec(rawSetCookie)?.[0] ?? null;

  return { status: res.status, body: json, setCookie: rawSetCookie, refreshCookie };
}

async function resetTestUser() {
  await conn.query('DELETE FROM user_session WHERE user_id IN (SELECT id FROM user WHERE student_no = ?)', [TEST_STUDENT_NO]);
  await conn.query('DELETE FROM user WHERE student_no = ?', [TEST_STUDENT_NO]);
  await conn.query('DELETE FROM student_roster WHERE student_no = ?', [TEST_STUDENT_NO]);
  await conn.query(
    `INSERT INTO student_roster (student_no, real_name, college, class_name, enrollment_year, batch_no)
     VALUES (?, ?, '信息学院', '测试班', 2026, 'auth-test')`,
    [TEST_STUDENT_NO, TEST_REAL_NAME]
  );
}

async function clearLock(studentNo) {
  await conn.query('UPDATE user SET failed_login_count = 0, locked_until = NULL WHERE student_no = ?', [
    studentNo
  ]);
}

async function setStatus(studentNo, status) {
  await conn.query('UPDATE user SET status = ? WHERE student_no = ?', [status, studentNo]);
}

before(async () => {
  conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME || 'loulqing',
    // MySQL 8 的 caching_sha2_password 在非 TLS 连接下需要允许取公钥（本地开发）
    allowPublicKeyRetrieval: true
  });
  await resetTestUser();
  // 建号用例固定使用名单里的 20261201002，需先清掉可能存在的旧账号（其它测试也会用到该学号）
  await conn.query('DELETE FROM user WHERE student_no = ?', ['20261201002']);
  await conn.query(
    `INSERT INTO user (student_no, password_hash, must_change_password, real_name, nickname, role, status, credit_score)
     VALUES (?, ?, 0, ?, ?, 'student', 'active', 100)
     ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash)`,
    [TEST_STUDENT_NO, await bcrypt.hash(TEST_PASSWORD, 10), TEST_REAL_NAME, TEST_REAL_NAME]
  );
});

after(async () => {
  if (!conn) return;
  await conn.query('DELETE FROM user_session WHERE user_id IN (SELECT id FROM user WHERE student_no = ?)', [TEST_STUDENT_NO]);
  await conn.query('DELETE FROM user WHERE student_no = ?', [TEST_STUDENT_NO]);
  await conn.query('DELETE FROM student_roster WHERE student_no = ?', [TEST_STUDENT_NO]);
  await clearLock('20261201001');
  await conn.end();
});

describe('登录 POST /auth/login', () => {
  test('学号 + 密码正确：返回双令牌、用户信息与角色落地页', async () => {
    const res = await api('/auth/login', {
      method: 'POST',
      body: { studentNo: '20261201001', password: 'student@123' }
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.code, 0);
    assert.ok(res.body.data.accessToken.split('.').length === 3, 'accessToken 应为 JWT');
    assert.equal(res.body.data.expiresIn, 7200, 'access 有效期 2 小时');
    assert.equal(res.body.data.user.studentNo, '20261201001');
    assert.equal(res.body.data.user.role, 'student');
    assert.equal(res.body.data.homePath, '/');
    assert.match(res.setCookie, /lq_refresh=.+HttpOnly/i, 'refresh 必须写 httpOnly Cookie');
    assert.ok(res.body.data.user.lastLoginAt, '登录后应更新 last_login_at');
  });

  test('参数格式不合法返回 400 且字段级标红', async () => {
    const res = await api('/auth/login', {
      method: 'POST',
      body: { studentNo: '12345', password: 'short' }
    });

    assert.equal(res.status, 400);
    assert.equal(res.body.code, 1006);
    assert.ok(res.body.data.fields.studentNo);
    assert.ok(res.body.data.fields.password);
  });

  test('密码错误返回 401 与子码 1002，并提示剩余次数', async () => {
    await clearLock('20261201001');
    const res = await api('/auth/login', {
      method: 'POST',
      body: { studentNo: '20261201001', password: 'wrongpass1' }
    });

    assert.equal(res.status, 401);
    assert.equal(res.body.code, 1002);
    assert.equal(res.body.message, '学号或密码错误');
    assert.equal(res.body.data.attemptsLeft, 4);
  });

  test('不存在的学号与错误密码口径一致（不暴露账号是否存在）', async () => {
    const res = await api('/auth/login', {
      method: 'POST',
      body: { studentNo: '20991299999', password: 'wrongpass1' }
    });

    assert.equal(res.status, 401);
    assert.equal(res.body.code, 1002);
    assert.equal(res.body.message, '学号或密码错误');
    assert.equal(res.body.data.attemptsLeft, undefined);
  });

  test('连续失败 5 次锁定 15 分钟，返回 429 与剩余秒数', async () => {
    await clearLock('20261201001');
    let last;
    for (let i = 0; i < 5; i += 1) {
      last = await api('/auth/login', {
        method: 'POST',
        body: { studentNo: '20261201001', password: 'wrongpass1' }
      });
    }

    assert.equal(last.status, 429);
    assert.equal(last.body.code, 1003);
    const remaining = last.body.data.remainingSeconds;
    assert.ok(remaining > 840 && remaining <= 900, `剩余秒数应接近 900，实际 ${remaining}`);

    // 锁定期间即使密码正确也拒绝
    const correctWhileLocked = await api('/auth/login', {
      method: 'POST',
      body: { studentNo: '20261201001', password: 'student@123' }
    });
    assert.equal(correctWhileLocked.status, 429);
    assert.equal(correctWhileLocked.body.code, 1003);

    await clearLock('20261201001');
  });

  test('账号被禁用时 403 子码 1004，密码错误仍返回 401', async () => {
    await setStatus('20261201001', 'disabled');
    try {
      const disabled = await api('/auth/login', {
        method: 'POST',
        body: { studentNo: '20261201001', password: 'student@123' }
      });
      assert.equal(disabled.status, 403);
      assert.equal(disabled.body.code, 1004);

      const wrongPassword = await api('/auth/login', {
        method: 'POST',
        body: { studentNo: '20261201001', password: 'wrongpass1' }
      });
      assert.equal(wrongPassword.status, 401);
      assert.equal(wrongPassword.body.code, 1002);
    } finally {
      await setStatus('20261201001', 'active');
      await clearLock('20261201001');
    }
  });
});

describe('注册 POST /auth/register', () => {
  test('学号不在名单：422 子码 1001', async () => {
    const res = await api('/auth/register', {
      method: 'POST',
      body: { studentNo: '20261209999', realName: '名单外', password: TEST_PASSWORD }
    });

    assert.equal(res.status, 422);
    assert.equal(res.body.code, 1001);
    assert.equal(res.body.data.field, 'studentNo');
  });

  test('姓名与名单不一致：422 子码 1001', async () => {
    const res = await api('/auth/register', {
      method: 'POST',
      body: { studentNo: TEST_STUDENT_NO, realName: '不对的名字', password: TEST_PASSWORD }
    });

    assert.equal(res.status, 422);
    assert.equal(res.body.code, 1001);
    assert.equal(res.body.data.field, 'realName');
  });

  test('密码强度不足：400 子码 1008', async () => {
    const res = await api('/auth/register', {
      method: 'POST',
      body: { studentNo: '20261201002', realName: '李四', password: 'abcdefgh' }
    });

    assert.equal(res.status, 400);
    assert.equal(res.body.code, 1008);
    assert.ok(res.body.data.fields.password);
  });

  test('名单匹配则建号，role 固定 student 且不签发凭证', async () => {
    const res = await api('/auth/register', {
      method: 'POST',
      body: {
        studentNo: '20261201002',
        realName: '李四',
        password: 'Lisi@12345',
        building: '西区 3 号楼',
        role: 'admin' // 接口应忽略该字段
      }
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.code, 0);
    assert.ok(res.body.data.userId > 0);
    assert.equal(res.body.data.accessToken, undefined, '注册不返回任何凭证');
    assert.equal(res.refreshCookie, null);

    const [rows] = await conn.query(
      'SELECT role, status, building, enrollment_year FROM user WHERE student_no = ?',
      ['20261201002']
    );
    assert.equal(rows[0].role, 'student');
    assert.equal(rows[0].status, 'active');
    assert.equal(rows[0].building, '西区 3 号楼');
    assert.equal(rows[0].enrollment_year, 2026);

    await conn.query('DELETE FROM user WHERE student_no = ?', ['20261201002']);
  });

  test('重复注册同一学号：409 子码 1007', async () => {
    const res = await api('/auth/register', {
      method: 'POST',
      body: { studentNo: TEST_STUDENT_NO, realName: TEST_REAL_NAME, password: TEST_PASSWORD }
    });

    assert.equal(res.status, 409);
    assert.equal(res.body.code, 1007);
  });
});

describe('会话 POST /auth/refresh · /auth/logout · GET /auth/me', () => {
  test('刷新轮换 token：旧的 refresh 立即失效，新的可用', async () => {
    const login = await api('/auth/login', {
      method: 'POST',
      body: { studentNo: TEST_STUDENT_NO, password: TEST_PASSWORD }
    });
    const oldCookie = login.refreshCookie;
    assert.ok(oldCookie);

    const first = await api('/auth/refresh', { method: 'POST', cookie: oldCookie });
    assert.equal(first.status, 200);
    assert.equal(first.body.code, 0);
    assert.ok(first.body.data.accessToken);
    assert.notEqual(first.refreshCookie, oldCookie, 'refresh token 必须轮换');

    const reuseOld = await api('/auth/refresh', { method: 'POST', cookie: oldCookie });
    assert.equal(reuseOld.status, 401);
    assert.equal(reuseOld.body.code, 1005);

    const reuseNew = await api('/auth/refresh', { method: 'POST', cookie: first.refreshCookie });
    assert.equal(reuseNew.status, 200);
  });

  test('/auth/me 需要 access token，禁用账号即时失效', async () => {
    const login = await api('/auth/login', {
      method: 'POST',
      body: { studentNo: TEST_STUDENT_NO, password: TEST_PASSWORD }
    });
    const token = login.body.data.accessToken;

    const okRes = await api('/auth/me', { token });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.data.user.studentNo, TEST_STUDENT_NO);

    const noToken = await api('/auth/me');
    assert.equal(noToken.status, 401);
    assert.equal(noToken.body.code, 1009);

    const tampered = await api('/auth/me', { token: `${token}x` });
    assert.equal(tampered.status, 401);

    await setStatus(TEST_STUDENT_NO, 'disabled');
    const disabledRes = await api('/auth/me', { token });
    assert.equal(disabledRes.status, 403);
    assert.equal(disabledRes.body.code, 1004);
    await setStatus(TEST_STUDENT_NO, 'active');
  });

  test('登出撤销会话，之后 refresh 失败', async () => {
    const login = await api('/auth/login', {
      method: 'POST',
      body: { studentNo: TEST_STUDENT_NO, password: TEST_PASSWORD }
    });
    const cookie = login.refreshCookie;

    const logout = await api('/auth/logout', { method: 'POST', cookie });
    assert.equal(logout.status, 200);
    assert.equal(logout.body.code, 0);

    const afterLogout = await api('/auth/refresh', { method: 'POST', cookie });
    assert.equal(afterLogout.status, 401);
    assert.equal(afterLogout.body.code, 1005);
  });
});

describe('修改密码 PATCH /auth/password', () => {
  test('旧密码错误 401；改密成功后全部会话失效', async () => {
    const login = await api('/auth/login', {
      method: 'POST',
      body: { studentNo: TEST_STUDENT_NO, password: TEST_PASSWORD }
    });
    const token = login.body.data.accessToken;

    const wrongOld = await api('/auth/password', {
      method: 'PATCH',
      token,
      body: { oldPassword: 'wrongpass1', newPassword: 'Newpass@123' }
    });
    assert.equal(wrongOld.status, 401);
    assert.equal(wrongOld.body.code, 1002);

    const changed = await api('/auth/password', {
      method: 'PATCH',
      token,
      body: { oldPassword: TEST_PASSWORD, newPassword: 'Newpass@123' }
    });
    assert.equal(changed.status, 200);
    assert.ok(changed.body.data.revokedSessions >= 1);

    // 原 refresh 会话已被撤销
    const refreshAfterChange = await api('/auth/refresh', {
      method: 'POST',
      cookie: login.refreshCookie
    });
    assert.equal(refreshAfterChange.status, 401);

    // 新密码可登录，再改回原密码
    const relogin = await api('/auth/login', {
      method: 'POST',
      body: { studentNo: TEST_STUDENT_NO, password: 'Newpass@123' }
    });
    assert.equal(relogin.status, 200);

    const revert = await api('/auth/password', {
      method: 'PATCH',
      token: relogin.body.data.accessToken,
      body: { oldPassword: 'Newpass@123', newPassword: TEST_PASSWORD }
    });
    assert.equal(revert.status, 200);
  });
});
