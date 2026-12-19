// [AI-GENERATED] 审核员测试密码统一为 auditor@12345 由 AI 修改。
/**
 * 履约链路自测（F5）：确认 → 投递 → 买家取码 → 核销完成；另测面交与 48h 超时
 * 用法：node scripts/test-fulfill.js
 */
import 'dotenv/config';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const API = `${BASE}/api`;

const SELLER = { studentNo: '20261201001', password: 'student@123' };
const BUYER = { studentNo: '20261201003', password: 'Test@12345', realName: '王五' };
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

async function publishAndApprove(sellerToken, auditorToken, { deliveryMode, meetSlots = [], title }) {
  const cats = await api('/categories');
  const leaf = cats.body.data.flat.find((c) => c.parentId);
  const tags = await api('/tags?scope=item');
  const tagIds = (tags.body.data.list || []).slice(0, 1).map((t) => t.id);

  const created = await api('/items', {
    method: 'POST',
    token: sellerToken,
    body: {
      title,
      categoryId: leaf.id,
      price: 40,
      conditionLevel: 'good',
      images: ['/uploads/demo-1.jpg'],
      building: '东区6号楼',
      deliveryMode,
      meetSlots,
      isBulky: false,
      saleType: 'normal',
      tagIds,
      description: 'F5 自测'
    }
  });
  const itemId = created.body.data?.itemId;
  await api(`/admin/items/${itemId}/audit`, { method: 'PATCH', token: auditorToken, body: { action: 'approve' } });
  return itemId;
}

async function payOrder(token, orderId, orderNo, amount) {
  const pay = await api(`/orders/${orderId}/pay`, { method: 'POST', token, body: { channel: 'wechat' } });
  await api('/pay/callback', {
    method: 'POST',
    body: { outTradeNo: orderNo, tradeNo: pay.body.data?.payTradeNo, amount, sign: 'mock-sign' }
  });
  return pay;
}

/** 买家用真实注册流程创建（名单里 01003 = 王五），已存在则忽略 */
async function ensureBuyer() {
  await api('/auth/register', {
    method: 'POST',
    body: { studentNo: BUYER.studentNo, realName: BUYER.realName, password: BUYER.password }
  });
}

async function main() {
  await ensureBuyer();
  const sellerLogin = await api('/auth/login', { method: 'POST', body: SELLER });
  const sellerToken = sellerLogin.body.data?.accessToken;
  const buyerLogin = await api('/auth/login', { method: 'POST', body: BUYER });
  const buyerToken = buyerLogin.body.data?.accessToken;
  check('卖家/买家登录', !!sellerToken && !!buyerToken);

  await ensureAuditor();
  const auditorLogin = await api('/auth/login', { method: 'POST', body: AUDITOR });
  const auditorToken = auditorLogin.body.data?.accessToken;

  const pickupLocs = await api('/locations?type=pickup');
  const pickupId = pickupLocs.body.data.list[0].id;
  const meetLocs = await api('/locations?type=meet');
  const meetId = meetLocs.body.data.list[0].id;

  // ============ 自提分支 ============
  const itemId = await publishAndApprove(sellerToken, auditorToken, {
    deliveryMode: ['pickup'],
    title: `F5 自提商品 ${Date.now()}`
  });
  const order = await api('/orders', {
    method: 'POST',
    token: buyerToken,
    body: { itemId, deliveryMode: 'pickup', locationId: pickupId }
  });
  const orderId = order.body.data?.orderId;
  const orderNo = order.body.data?.orderNo;
  await payOrder(buyerToken, orderId, orderNo, 40);
  check('订单已支付', (await api(`/orders/${orderId}`, { token: buyerToken })).body.data?.status === 'paid');

  const confirm = await api(`/orders/${orderId}/confirm`, { method: 'PATCH', token: sellerToken });
  check('卖家确认 → confirmed', confirm.status === 200 && confirm.body.data?.status === 'confirmed', JSON.stringify(confirm.body).slice(0, 120));

  const buyerBeforeDeliver = await api(`/orders/${orderId}`, { token: buyerToken });
  check('未投递前买家看不到交割码', buyerBeforeDeliver.body.data?.tradeCode === null);

  const deliverNoPhoto = await api(`/orders/${orderId}/deliver`, { method: 'PATCH', token: sellerToken, body: {} });
  check('投递缺照片 → 422', deliverNoPhoto.status === 422, JSON.stringify(deliverNoPhoto.body).slice(0, 120));

  const deliver = await api(`/orders/${orderId}/deliver`, {
    method: 'PATCH',
    token: sellerToken,
    body: { photoUrl: '/uploads/deliver-1.jpg' }
  });
  check('卖家投递 → delivered', deliver.status === 200 && deliver.body.data?.status === 'delivered', JSON.stringify(deliver.body).slice(0, 120));

  const buyerAfterDeliver = await api(`/orders/${orderId}`, { token: buyerToken });
  const code = buyerAfterDeliver.body.data?.tradeCode;
  check('投递后买家可见 6 位码', /^\d{6}$/.test(String(code)), `code=${code}`);

  const sellerView = await api(`/orders/${orderId}`, { token: sellerToken });
  check('卖家看不到明文码', sellerView.body.data?.tradeCode === null);

  const wrongCode = String((Number(code) + 1) % 1000000).padStart(6, '0');
  const completeWrong = await api(`/orders/${orderId}/complete`, {
    method: 'PATCH',
    token: buyerToken,
    body: { tradeCode: wrongCode }
  });
  check('错误码 → 422 并提示剩余次数', completeWrong.status === 422, JSON.stringify(completeWrong.body).slice(0, 120));

  const complete = await api(`/orders/${orderId}/complete`, {
    method: 'PATCH',
    token: buyerToken,
    body: { tradeCode: code }
  });
  check('买家核销 → completed', complete.status === 200 && complete.body.data?.status === 'completed', JSON.stringify(complete.body).slice(0, 120));

  const sold = await api(`/items/${itemId}`);
  check('商品变为 sold', sold.body.data?.status === 'sold');

  const sellerComplete = await api(`/orders/${orderId}/complete`, {
    method: 'PATCH',
    token: sellerToken,
    body: { tradeCode: code }
  });
  check('卖家核销自提单 → 403', sellerComplete.status === 403);

  // ============ 面交分支 ============
  const meetItemId = await publishAndApprove(sellerToken, auditorToken, {
    deliveryMode: ['meet'],
    meetSlots: ['weekend_day'],
    title: `F5 面交商品 ${Date.now()}`
  });
  const meetOrder = await api('/orders', {
    method: 'POST',
    token: buyerToken,
    body: { itemId: meetItemId, deliveryMode: 'meet', locationId: meetId, remark: '面交时段：周末白天' }
  });
  const meetOrderId = meetOrder.body.data?.orderId;
  await payOrder(buyerToken, meetOrderId, meetOrder.body.data?.orderNo, 40);
  await api(`/orders/${meetOrderId}/confirm`, { method: 'PATCH', token: sellerToken });

  const meetBuyerView = await api(`/orders/${meetOrderId}`, { token: buyerToken });
  const meetCode = meetBuyerView.body.data?.tradeCode;
  check('面交确认后买家可见码（用于出示）', /^\d{6}$/.test(String(meetCode)), `code=${meetCode}`);

  const meetCompleteByBuyer = await api(`/orders/${meetOrderId}/complete`, {
    method: 'PATCH',
    token: buyerToken,
    body: { tradeCode: meetCode }
  });
  check('面交由买家核销 → 403', meetCompleteByBuyer.status === 403);

  const meetComplete = await api(`/orders/${meetOrderId}/complete`, {
    method: 'PATCH',
    token: sellerToken,
    body: { tradeCode: meetCode }
  });
  check('面交卖家核销 → completed', meetComplete.status === 200 && meetComplete.body.data?.status === 'completed');

  // ============ 48 小时未取件分支 ============
  const timeoutItemId = await publishAndApprove(sellerToken, auditorToken, {
    deliveryMode: ['pickup'],
    title: `F5 超时商品 ${Date.now()}`
  });
  const timeoutOrder = await api('/orders', {
    method: 'POST',
    token: buyerToken,
    body: { itemId: timeoutItemId, deliveryMode: 'pickup', locationId: pickupId }
  });
  const timeoutOrderId = timeoutOrder.body.data?.orderId;
  await payOrder(buyerToken, timeoutOrderId, timeoutOrder.body.data?.orderNo, 40);
  await api(`/orders/${timeoutOrderId}/confirm`, { method: 'PATCH', token: sellerToken });
  await api(`/orders/${timeoutOrderId}/deliver`, {
    method: 'PATCH',
    token: sellerToken,
    body: { photoUrl: '/uploads/deliver-2.jpg' }
  });

  await db.query('UPDATE trade_order SET pickup_deadline = DATE_SUB(NOW(), INTERVAL 1 MINUTE) WHERE id = ?', [timeoutOrderId]);
  const expiredView = await api(`/orders/${timeoutOrderId}`, { token: buyerToken });
  check('48h 未取件 → refunded', expiredView.body.data?.status === 'refunded', `status=${expiredView.body.data?.status}`);

  const freed = await api(`/items/${timeoutItemId}`);
  check('商品回在售并记录寄存点', freed.body.data?.status === 'on_sale');

  const [storage] = await db.query('SELECT storage_location_id FROM item WHERE id = ?', [timeoutItemId]);
  check('寄存点位已写入（货在驿站）', storage[0]?.storage_location_id === pickupId, `storage=${storage[0]?.storage_location_id}`);

  // 清理：三个商品下架
  await db.query("UPDATE item SET status = 'offline' WHERE id IN (?, ?, ?)", [itemId, meetItemId, timeoutItemId]);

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
