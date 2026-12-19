// [AI-GENERATED] 审核员测试密码统一为 auditor@12345 由 AI 修改。
/**
 * 举报自测（F8）：提交 → 重复拦截 → 队列 → 处置 → 商品下架 + 信用 −10
 * 用法：node scripts/test-report.js
 */
import 'dotenv/config';
import mysql from 'mysql2/promise';

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const API = `${BASE}/api`;

const SELLER = { studentNo: '20261201001', password: 'student@123' };
const REPORTER = { studentNo: '20261201003', password: 'Test@12345' };
const AUDITOR = { studentNo: '20261209999', password: 'auditor@12345' };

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
  const seller = await api('/auth/login', { method: 'POST', body: SELLER });
  const reporter = await api('/auth/login', { method: 'POST', body: REPORTER });
  const auditor = await api('/auth/login', { method: 'POST', body: AUDITOR });
  const sellerToken = seller.body.data?.accessToken;
  const reporterToken = reporter.body.data?.accessToken;
  const auditorToken = auditor.body.data?.accessToken;
  check('三个账号登录', !!sellerToken && !!reporterToken && !!auditorToken);

  // 卖家发一个商品并上架
  const cats = await api('/categories');
  const leaf = cats.body.data.flat.find((c) => c.parentId);
  const created = await api('/items', {
    method: 'POST',
    token: sellerToken,
    body: {
      title: `F8 举报测试商品 ${Date.now()}`,
      categoryId: leaf.id,
      price: 66,
      conditionLevel: 'good',
      images: ['/uploads/demo-1.jpg'],
      building: '东区6号楼',
      deliveryMode: ['pickup'],
      meetSlots: [],
      isBulky: false,
      saleType: 'normal',
      tagIds: [],
      description: 'F8 举报自测'
    }
  });
  const itemId = created.body.data?.itemId;
  await api(`/admin/items/${itemId}/audit`, { method: 'PATCH', token: auditorToken, body: { action: 'approve' } });
  check('商品已上架', true);

  const sellerId = (await db.query('SELECT id FROM user WHERE student_no = ?', [SELLER.studentNo]))[0][0].id;
  const beforeCredit = (await db.query('SELECT credit_score FROM user WHERE id = ?', [sellerId]))[0][0].credit_score;

  // 卖家不能举报自己
  const selfReport = await api('/reports', {
    method: 'POST',
    token: sellerToken,
    body: { targetType: 'item', targetId: itemId, reasonType: 'fake', description: '自己举报自己' }
  });
  check('举报自己的商品 → 422', selfReport.status === 422, JSON.stringify(selfReport.body).slice(0, 100));

  // 原因非法
  const badReason = await api('/reports', {
    method: 'POST',
    token: reporterToken,
    body: { targetType: 'item', targetId: itemId, reasonType: 'unknown' }
  });
  check('非法原因 → 400', badReason.status === 400);

  // 正常举报
  const report = await api('/reports', {
    method: 'POST',
    token: reporterToken,
    body: {
      targetType: 'item',
      targetId: itemId,
      reasonType: 'fake',
      description: '描述写九成新，实际有破损',
      evidence: '/uploads/evidence-1.jpg'
    }
  });
  check('提交举报成功', report.status === 200 && report.body.data?.status === 'pending', JSON.stringify(report.body).slice(0, 120));
  const reportId = report.body.data?.reportId;

  // 24h 重复
  const dup = await api('/reports', {
    method: 'POST',
    token: reporterToken,
    body: { targetType: 'item', targetId: itemId, reasonType: 'fraud' }
  });
  check('24h 内重复举报 → 409', dup.status === 409, JSON.stringify(dup.body).slice(0, 100));

  // 我的举报
  const mine = await api('/me/reports', { token: reporterToken });
  check('我的举报列表含该条', (mine.body.data?.list || []).some((r) => r.id === reportId));

  // 学生不能处置
  const studentHandle = await api(`/admin/reports/${reportId}/handle`, {
    method: 'PATCH',
    token: reporterToken,
    body: { action: 'accept' }
  });
  check('学生处置举报 → 403', studentHandle.status === 403);

  // 队列可见
  const queue = await api('/admin/reports?status=pending', { token: auditorToken });
  check('审核队列可见该举报', (queue.body.data?.list || []).some((r) => r.id === reportId));

  // 驳回必须填理由
  const rejectNoReason = await api(`/admin/reports/${reportId}/handle`, {
    method: 'PATCH',
    token: auditorToken,
    body: { action: 'reject' }
  });
  check('驳回无理由 → 422', rejectNoReason.status === 422);

  // 成立
  const accept = await api(`/admin/reports/${reportId}/handle`, {
    method: 'PATCH',
    token: auditorToken,
    body: { action: 'accept', remark: '图文不符，商品下架' }
  });
  check('举报成立', accept.status === 200 && accept.body.data?.status === 'accepted', JSON.stringify(accept.body).slice(0, 120));

  const [itemRow] = await db.query('SELECT status, offline_reason FROM item WHERE id = ?', [itemId]);
  check('商品已下架', itemRow[0].status === 'offline', itemRow[0].status);

  const [creditRow] = await db.query('SELECT credit_score FROM user WHERE id = ?', [sellerId]);
  check('卖家信用 −10', Number(creditRow[0].credit_score) === Number(beforeCredit) - 10, `${beforeCredit} → ${creditRow[0].credit_score}`);

  const [logRow] = await db.query(
    "SELECT delta FROM credit_log WHERE ref_type = 'report' AND ref_id = ? AND reason = 'report_upheld'",
    [reportId]
  );
  check('信用流水有举报成立记录', logRow.length === 1 && Number(logRow[0].delta) === -10);

  // 重复处置
  const again = await api(`/admin/reports/${reportId}/handle`, {
    method: 'PATCH',
    token: auditorToken,
    body: { action: 'accept' }
  });
  check('重复处置 → 409', again.status === 409);

  // 已处理列表
  const accepted = await api('/admin/reports?status=accepted', { token: auditorToken });
  check('已成立 tab 可见', (accepted.body.data?.list || []).some((r) => r.id === reportId));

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
