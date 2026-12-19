// [AI-GENERATED] 商品删除回归测试、图片路径及审核员密码统一由 AI 生成/修改。
/**
 * 商品模块自测（F2 / F3）：发布 → 审核 → 列表 → 详情 → 下架 → 重新上架
 * 用法：node scripts/test-item.js
 *
 * 审核用临时审核员账号，不依赖真实管理员的密码（管理员可能已改密）
 */
import 'dotenv/config';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const API = `${BASE}/api`;

const STUDENT = { studentNo: '20261201001', password: 'student@123' };
const AUDITOR = { studentNo: '20261209999', password: 'auditor@12345' };

const db = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME,
  allowPublicKeyRetrieval: true
});

async function ensureAuditor() {
  const hash = await bcrypt.hash(AUDITOR.password, 10);
  await db.query(
    `INSERT INTO user (student_no, password_hash, must_change_password, real_name, nickname, role, status, credit_score)
     VALUES (?, ?, 0, '测试审核员', '测试审核员', 'auditor', 'active', 100)
     ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = 'auditor', status = 'active', must_change_password = 0`,
    [AUDITOR.studentNo, hash]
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
  const stuLogin = await api('/auth/login', { method: 'POST', body: STUDENT });
  check('学生登录', stuLogin.status === 200, JSON.stringify(stuLogin.body).slice(0, 120));
  const stuToken = stuLogin.body.data?.accessToken;

  await ensureAuditor();
  const auditorLogin = await api('/auth/login', { method: 'POST', body: AUDITOR });
  check('审核员登录（临时测试账号）', auditorLogin.status === 200, JSON.stringify(auditorLogin.body).slice(0, 120));
  const auditorToken = auditorLogin.body.data?.accessToken;

  const cats = await api('/categories');
  const leaf = cats.body.data?.flat?.find((c) => c.parentId);
  check('分类字典（两级）', cats.status === 200 && !!leaf, `total=${cats.body.data?.total}`);

  const tags = await api('/tags?scope=item');
  const tagIds = (tags.body.data?.list || []).slice(0, 2).map((t) => t.id);
  check('标签字典（item 域）', tags.status === 200 && tagIds.length === 2, `count=${tags.body.data?.total}`);

  const locs = await api('/locations?type=pickup');
  check('自提点字典', locs.status === 200 && (locs.body.data?.list || []).length > 0);

  const create = await api('/items', {
    method: 'POST',
    token: stuToken,
    body: {
      title: `测试台灯 ${Date.now()}`,
      categoryId: leaf.id,
      price: 25.5,
      originalPrice: 59,
      conditionLevel: 'like_new',
      images: ['/uploads/demo-book.svg'],
      building: '东区6号楼',
      deliveryMode: ['pickup'],
      meetSlots: [],
      isBulky: false,
      saleType: 'normal',
      tagIds,
      description: '自测用商品，可忽略'
    }
  });
  check('发布商品 → pending', create.status === 200 && create.body.data?.status === 'pending', JSON.stringify(create.body));
  const itemId = create.body.data?.itemId;

  const bad = await api('/items', { method: 'POST', token: stuToken, body: { price: 1 } });
  check('缺字段 → 400 + 字段级错误', bad.status === 400 && !!bad.body.data?.fields?.title, JSON.stringify(bad.body).slice(0, 160));

  const mine = await api('/me/items', { token: stuToken });
  check('我发布的包含该商品', mine.status === 200 && (mine.body.data?.list || []).some((i) => i.id === itemId));

  const beforeAudit = await api('/items?keyword=测试台灯');
  check('未审核商品不进公开列表', beforeAudit.status === 200 && (beforeAudit.body.data?.list || []).length === 0);

  const queue = await api('/admin/items?status=pending', { token: auditorToken });
  check('审核队列可见', queue.status === 200 && (queue.body.data?.list || []).some((i) => i.id === itemId));

  const approve = await api(`/admin/items/${itemId}/audit`, {
    method: 'PATCH',
    token: auditorToken,
    body: { action: 'approve' }
  });
  check('审核通过 → on_sale', approve.status === 200 && approve.body.data?.status === 'on_sale', JSON.stringify(approve.body));

  const list = await api('/items?keyword=测试台灯&sort=newest');
  const found = (list.body.data?.list || []).find((i) => i.id === itemId);
  check('上架后出现在公开列表', list.status === 200 && !!found, `total=${list.body.data?.total}`);
  check(
    '列表带卖家信用与图片',
    !!found && found.cover === '/uploads/demo-book.svg' && typeof found.seller?.creditScore === 'number'
  );

  const detail = await api(`/items/${itemId}`, { token: stuToken });
  check('详情返回标签与卖家摘要', detail.status === 200 && detail.body.data?.tags?.length === 2 && !!detail.body.data?.seller?.studentNo);
  check('本人查看自己的商品不可预约', detail.body.data?.canBook === false && detail.body.data?.blockReason?.includes('你发布'));

  const detailGuest = await api(`/items/${itemId}`);
  check('游客查看可预约', detailGuest.status === 200 && detailGuest.body.data?.canBook === true);

  const offline = await api(`/items/${itemId}/status`, { method: 'PATCH', token: stuToken, body: { action: 'offline' } });
  check('下架 → offline', offline.status === 200 && offline.body.data?.status === 'offline', JSON.stringify(offline.body));

  const relist = await api(`/items/${itemId}/status`, { method: 'PATCH', token: stuToken, body: { action: 'relist' } });
  check('重新上架 → pending（需再审）', relist.status === 200 && relist.body.data?.status === 'pending');

  const forbid = await api(`/admin/items/${itemId}/audit`, { method: 'PATCH', token: stuToken, body: { action: 'approve' } });
  check('学生调审核接口 → 403', forbid.status === 403, JSON.stringify(forbid.body).slice(0, 120));

  // [AI-GENERATED] 商品软删除接口及删除后可见性回归测试
  // 清理：驳回后由卖家软删除，同时验证删除接口和删除后的可见性
  await api(`/admin/items/${itemId}/audit`, {
    method: 'PATCH',
    token: auditorToken,
    body: { action: 'reject', reason: '自测数据清理' }
  });
  const removed = await api(`/items/${itemId}`, { method: 'DELETE', token: stuToken });
  check('卖家删除商品 → deleted', removed.status === 200 && removed.body.data?.deleted === true, JSON.stringify(removed.body));

  const detailAfterDelete = await api(`/items/${itemId}`, { token: stuToken });
  check('删除后详情 → 404', detailAfterDelete.status === 404, JSON.stringify(detailAfterDelete.body));
  const mineAfterDelete = await api('/me/items', { token: stuToken });
  check(
    '删除后不出现在我的发布',
    mineAfterDelete.status === 200 && !(mineAfterDelete.body.data?.list || []).some((i) => i.id === itemId)
  );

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
