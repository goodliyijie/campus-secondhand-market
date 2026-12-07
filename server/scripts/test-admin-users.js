/**
 * 用户管理自测（F10）：列表/搜索/禁用/启用/改角色/重置密码/越权/审计
 * 用法：node scripts/test-admin-users.js
 */
import 'dotenv/config';
import mysql from 'mysql2/promise';

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const API = `${BASE}/api`;

const ADMIN = { studentNo: '20261209998', password: 'Admin@12345' };
const SELLER = { studentNo: '20261201001', password: 'student@123' };
const TARGET = '20261201002';

const db = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME,
  allowPublicKeyRetrieval: true
});

async function api(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${API}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, body: json };
}

let pass = 0;
let fail = 0;
function check(name, cond, detail = '') {
  if (cond) {
    pass += 1;
    console.log(`  ✔ ${name}`);
  } else {
    fail += 1;
    console.log(`  ✖ ${name} ${detail}`);
  }
}

async function main() {
  const adminLogin = await api('/auth/login', { method: 'POST', body: ADMIN });
  check('管理员登录', adminLogin.status === 200, JSON.stringify(adminLogin.body).slice(0, 120));
  const adminToken = adminLogin.body.data?.accessToken;
  const adminId = (await db.query('SELECT id FROM user WHERE student_no = ?', [ADMIN.studentNo]))[0][0].id;

  const sellerLogin = await api('/auth/login', { method: 'POST', body: SELLER });
  const sellerToken = sellerLogin.body.data?.accessToken;
  const sellerId = (await db.query('SELECT id FROM user WHERE student_no = ?', [SELLER.studentNo]))[0][0].id;

  // 列表
  const list = await api('/admin/users?pageSize=50', { token: adminToken });
  check('用户列表可用', list.status === 200 && list.body.data.total >= 4, `total=${list.body.data?.total}`);
  check(
    '列表字段齐全',
    !!list.body.data.list[0]?.studentNo && typeof list.body.data.list[0]?.creditScore === 'number'
  );

  // 搜索
  const search = await api('/admin/users?keyword=20261201001', { token: adminToken });
  check('按学号搜索', search.body.data.list.length === 1 && search.body.data.list[0].studentNo === SELLER.studentNo);

  // 越权
  const forbidden = await api('/admin/users', { token: sellerToken });
  check('学生访问用户管理 → 403', forbidden.status === 403);
  const selfDisable = await api(`/admin/users/${adminId}/status`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'disabled' }
  });
  check('禁用自己 → 422', selfDisable.status === 422, JSON.stringify(selfDisable.body).slice(0, 100));

  // 禁用学生 → 会话立即失效
  const disable = await api(`/admin/users/${sellerId}/status`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'disabled' }
  });
  check('禁用学生账号', disable.status === 200 && disable.body.data.status === 'disabled');

  const afterDisable = await api('/me/credit', { token: sellerToken });
  check('禁用后旧 token 立即失效 403/401', [401, 403].includes(afterDisable.status), `status=${afterDisable.status}`);

  const relogin = await api('/auth/login', { method: 'POST', body: SELLER });
  check('禁用后无法登录', relogin.status === 403 && relogin.body.code === 1004, JSON.stringify(relogin.body).slice(0, 100));

  // 启用
  const enable = await api(`/admin/users/${sellerId}/status`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'active' }
  });
  check('恢复学生账号', enable.status === 200 && enable.body.data.status === 'active');
  const relogin2 = await api('/auth/login', { method: 'POST', body: SELLER });
  check('恢复后可正常登录', relogin2.status === 200);

  // 改角色
  const targetId = (await db.query('SELECT id FROM user WHERE student_no = ?', [TARGET]))[0][0]?.id;
  if (targetId) {
    const toAuditor = await api(`/admin/users/${targetId}/role`, {
      method: 'PATCH',
      token: adminToken,
      body: { role: 'auditor' }
    });
    check('改角色 → 审核员', toAuditor.status === 200 && toAuditor.body.data.role === 'auditor');

    const [roleRow] = await db.query('SELECT role FROM user WHERE id = ?', [targetId]);
    check('数据库角色已更新', roleRow[0].role === 'auditor');

    const badRole = await api(`/admin/users/${targetId}/role`, {
      method: 'PATCH',
      token: adminToken,
      body: { role: 'admin' }
    });
    check('不能授予 admin 角色 → 422', badRole.status === 422);

    const back = await api(`/admin/users/${targetId}/role`, {
      method: 'PATCH',
      token: adminToken,
      body: { role: 'student' }
    });
    check('改回学生', back.status === 200 && back.body.data.role === 'student');

    // 重置密码
    const reset = await api(`/admin/users/${targetId}/reset-password`, { method: 'POST', token: adminToken });
    check('重置密码返回临时密码', reset.status === 200 && /^Lq@\d{6}$/.test(reset.body.data?.tempPassword || ''), JSON.stringify(reset.body).slice(0, 120));

    const [mustRow] = await db.query('SELECT must_change_password FROM user WHERE id = ?', [targetId]);
    check('强制下次改密', Number(mustRow[0].must_change_password) === 1);

    const tempLogin = await api('/auth/login', {
      method: 'POST',
      body: { studentNo: TARGET, password: reset.body.data.tempPassword }
    });
    check('临时密码可登录且标记改密', tempLogin.status === 200 && tempLogin.body.data?.user?.mustChangePassword === true);

    // 还原密码，避免影响其它测试
    await db.query("UPDATE user SET must_change_password = 0 WHERE id = ?", [targetId]);
  }

  // 审计日志
  const [auditRows] = await db.query(
    `SELECT action FROM audit_log WHERE target_type = 'user' AND admin_id = ? ORDER BY id DESC LIMIT 10`,
    [adminId]
  );
  const actions = auditRows.map((row) => row.action);
  check('审计日志记录了禁用/启用', actions.includes('disable') && actions.includes('enable'), actions.join(','));
  check('审计日志记录了角色变更与重置', actions.includes('role_change') && actions.includes('reset_password'));

  await db.end();
  console.log(`\n结果：pass ${pass} / fail ${fail}`);
  process.exit(fail ? 1 : 0);
}

main().catch(async (error) => {
  console.error('测试异常：', error);
  try {
    await db.end();
  } catch {}
  process.exit(1);
});
