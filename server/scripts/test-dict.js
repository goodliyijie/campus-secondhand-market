// [AI-GENERATED] 分类删除回归测试由 AI 生成。
/**
 * 字典维护自测（F10）：分类/标签/点位的新增、改名、停用、规则拦截、审计
 * 用法：node scripts/test-dict.js
 */
import 'dotenv/config';
import mysql from 'mysql2/promise';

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
  const admin = await api('/auth/login', { method: 'POST', body: ADMIN });
  const adminToken = admin.body.data?.accessToken;
  const student = await api('/auth/login', { method: 'POST', body: STUDENT });
  const studentToken = student.body.data?.accessToken;
  check('管理员登录', !!adminToken);

  const suffix = Date.now().toString().slice(-5);

  // ===== 分类 =====
  const cats = await api('/admin/dict/categories', { token: adminToken });
  check('分类列表（含状态）', cats.status === 200 && cats.body.data.list.length > 0);
  check('列表带兜底标记字段', typeof cats.body.data.list[0].isSystem === 'boolean');

  const parent = cats.body.data.list.find((row) => !row.parentId);
  const newCat = await api('/admin/dict/categories', {
    method: 'POST',
    token: adminToken,
    body: { name: `测试分类${suffix}`, parentId: parent.id, sort: 99 }
  });
  check('新增二级分类', newCat.status === 200 && newCat.body.data.categoryId > 0);
  const catId = newCat.body.data.categoryId;

  const rename = await api(`/admin/dict/categories/${catId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { name: `改名分类${suffix}` }
  });
  check('分类改名', rename.status === 200 && rename.body.data.name === `改名分类${suffix}`);

  const disable = await api(`/admin/dict/categories/${catId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'disabled' }
  });
  check('分类停用', disable.status === 200 && disable.body.data.status === 'disabled');

  // [AI-GENERATED] 分类删除接口回归测试
  const removeCat = await api(`/admin/dict/categories/${catId}`, {
    method: 'DELETE',
    token: adminToken
  });
  check('删除空分类', removeCat.status === 200 && removeCat.body.data?.deleted === true, JSON.stringify(removeCat.body));

  const systemCat = cats.body.data.list.find((row) => row.isSystem);
  if (systemCat) {
    const block = await api(`/admin/dict/categories/${systemCat.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'disabled' }
    });
    check('兜底分类不可停用 → 422', block.status === 422, JSON.stringify(block.body).slice(0, 100));
  }

  // ===== 标签 =====
  const tag = await api('/admin/dict/tags', {
    method: 'POST',
    token: adminToken,
    body: { name: `测试标签${suffix}`, scope: 'item', sort: 50 }
  });
  check('新增标签', tag.status === 200 && tag.body.data.tagId > 0);
  const tagId = tag.body.data.tagId;

  const dupTag = await api('/admin/dict/tags', {
    method: 'POST',
    token: adminToken,
    body: { name: `测试标签${suffix}`, scope: 'item' }
  });
  check('同域同名标签不重复建', dupTag.status === 200 || dupTag.status === 409, `status=${dupTag.status}`);

  const disableTag = await api(`/admin/dict/tags/${tagId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'disabled' }
  });
  check('标签停用', disableTag.status === 200 && disableTag.body.data.status === 'disabled');

  const delTag = await api(`/admin/dict/tags/${tagId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'deleted' }
  });
  check('标签软删', delTag.status === 200 && delTag.body.data.status === 'deleted');

  const [deletedRow] = await db.query('SELECT status, deleted_at FROM tag WHERE id = ?', [tagId]);
  check('软删写入 deleted_at', deletedRow[0].status === 'deleted' && deletedRow[0].deleted_at !== null);

  // ===== 点位 =====
  const loc = await api('/admin/dict/locations', {
    method: 'POST',
    token: adminToken,
    body: { name: `测试驿站${suffix}`, type: 'pickup', building: '西区1号楼', openHours: '08:00-22:00', sort: 60 }
  });
  check('新增点位', loc.status === 200 && loc.body.data.locationId > 0);
  const locId = loc.body.data.locationId;

  const locList = await api('/admin/dict/locations?type=pickup', { token: adminToken });
  const created = locList.body.data.list.find((row) => row.id === locId);
  check('点位出现在列表且字段完整', !!created && created.openHours === '08:00-22:00' && created.building === '西区1号楼');

  const disableLoc = await api(`/admin/dict/locations/${locId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'disabled' }
  });
  check('点位停用', disableLoc.status === 200 && disableLoc.body.data.status === 'disabled');

  const publicLoc = await api('/locations?type=pickup');
  check('停用点位不再出现在前台字典', !(publicLoc.body.data.list || []).some((row) => row.id === locId));

  // ===== 权限与审计 =====
  const forbidden = await api('/admin/dict/categories', { token: studentToken });
  check('学生访问字典维护 → 403', forbidden.status === 403);

  const [auditRows] = await db.query(
    `SELECT target_type, action FROM audit_log WHERE target_id IN (?, ?, ?) ORDER BY id DESC`,
    [catId, tagId, locId]
  );
  const types = new Set(auditRows.map((row) => row.target_type));
  check(
    '三类字典写入审计日志',
    types.has('category') && types.has('tag') && types.has('location'),
    [...types].join(',')
  );

  // 清理
  await db.query('DELETE FROM audit_log WHERE target_id IN (?, ?, ?) AND target_type IN (\'category\',\'tag\',\'location\')', [catId, tagId, locId]);
  await db.query('DELETE FROM category WHERE id = ?', [catId]);
  await db.query('DELETE FROM tag WHERE id = ?', [tagId]);
  await db.query('DELETE FROM location WHERE id = ?', [locId]);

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
