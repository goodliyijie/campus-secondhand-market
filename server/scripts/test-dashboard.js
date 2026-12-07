/**
 * 数据看板自测（F10）：指标卡、趋势、交割分布、货架治理、权限
 * 用法：node scripts/test-dashboard.js
 *
 * 会创建/更新一个演示用管理员账号：20261209998 / Admin@12345
 */
import 'dotenv/config';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const API = `${BASE}/api`;

const ADMIN = { studentNo: '20261209998', password: 'Admin@12345' };
const STUDENT = { studentNo: '20261201001', password: 'student@123' };

const db = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME,
  allowPublicKeyRetrieval: true
});

async function ensureAdmin() {
  const hash = await bcrypt.hash(ADMIN.password, 10);
  await db.query(
    `INSERT INTO user (student_no, password_hash, must_change_password, real_name, nickname, role, status, credit_score)
     VALUES (?, ?, 0, '演示管理员', '演示管理员', 'admin', 'active', 100)
     ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = 'admin', status = 'active', must_change_password = 0`,
    [ADMIN.studentNo, hash]
  );
}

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
  await ensureAdmin();

  const adminLogin = await api('/auth/login', { method: 'POST', body: ADMIN });
  check('管理员登录（演示账号）', adminLogin.status === 200, JSON.stringify(adminLogin.body).slice(0, 120));
  const adminToken = adminLogin.body.data?.accessToken;

  const studentLogin = await api('/auth/login', { method: 'POST', body: STUDENT });
  const studentToken = studentLogin.body.data?.accessToken;

  const dash = await api('/admin/dashboard', { token: adminToken });
  check('看板接口可用', dash.status === 200, JSON.stringify(dash.body).slice(0, 160));

  const d = dash.body.data || {};
  check('包含四块数据', !!d.summary && !!d.trend && !!d.delivery && !!d.shelf);
  check(
    '指标卡字段齐全',
    typeof d.summary?.todayItems === 'number' &&
      typeof d.summary?.pendingItems === 'number' &&
      typeof d.summary?.activeOrders === 'number' &&
      typeof d.summary?.todayGmv === 'number',
    JSON.stringify(d.summary)
  );
  check('趋势返回 30 天且无空洞', Array.isArray(d.trend?.list) && d.trend.list.length === 30);
  check('趋势日期升序', d.trend.list[0].date < d.trend.list[d.trend.list.length - 1].date);
  check('交割分布含比例字段', Array.isArray(d.delivery?.modes));
  check(
    '货架治理含状态分布',
    Array.isArray(d.shelf?.byStatus) && typeof d.shelf?.zombie === 'number' && typeof d.shelf?.stored === 'number',
    JSON.stringify(d.shelf)
  );

  const studentDash = await api('/admin/dashboard', { token: studentToken });
  check('学生访问看板 → 403', studentDash.status === 403, JSON.stringify(studentDash.body).slice(0, 100));

  const guestDash = await api('/admin/dashboard');
  check('未登录访问看板 → 401', guestDash.status === 401);

  const summary = await api('/admin/dashboard/summary', { token: adminToken });
  check('summary 子接口可用', summary.status === 200 && summary.body.data.todayItems >= 0);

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
