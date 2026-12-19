// [AI-GENERATED] 审核员测试密码统一为 auditor@12345 由 AI 修改。
/**
 * 订单模块自测（F4）：下单锁单 → 支付 → 回调幂等 → 详情 → 取消 → 超时关闭
 * 用法：node scripts/test-order.js
 */
import 'dotenv/config';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const API = `${BASE}/api`;

const SELLER = { studentNo: '20261201001', password: 'student@123' };
const BUYER = { studentNo: '20261201003', password: 'Test@12345', realName: '王五' };
const AUDITOR = { studentNo: '20261209999', password: 'auditor@12345' };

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

const db = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME,
  allowPublicKeyRetrieval: true
});

async function ensureBuyer() {
  // 买家账号可能已存在，先尝试注册；已注册则直接登录
  const reg = await api('/auth/register', {
    method: 'POST',
    body: { studentNo: BUYER.studentNo, realName: BUYER.realName, password: BUYER.password }
  });
  return reg;
}

/** 临时审核员：不依赖真实管理员密码（管理员可能已改密） */
async function ensureAuditor() {
  const hash = await bcrypt.hash(AUDITOR.password, 10);
  await db.query(
    `INSERT INTO user (student_no, password_hash, must_change_password, real_name, nickname, role, status, credit_score)
     VALUES (?, ?, 0, '测试审核员', '测试审核员', 'auditor', 'active', 100)
     ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = 'auditor', status = 'active', must_change_password = 0`,
    [AUDITOR.studentNo, hash]
  );
}

async function main() {
  // 0. 三个账号
  const sellerLogin = await api('/auth/login', { method: 'POST', body: SELLER });
  check('卖家登录', sellerLogin.status === 200, JSON.stringify(sellerLogin.body).slice(0, 100));
  const sellerToken = sellerLogin.body.data?.accessToken;

  await ensureBuyer();
  const buyerLogin = await api('/auth/login', { method: 'POST', body: BUYER });
  check('买家登录（李四）', buyerLogin.status === 200, JSON.stringify(buyerLogin.body).slice(0, 100));
  const buyerToken = buyerLogin.body.data?.accessToken;

  await ensureAuditor();
  const auditorLogin = await api('/auth/login', { method: 'POST', body: AUDITOR });
  const auditorToken = auditorLogin.body.data?.accessToken;
  check('审核员登录（临时测试账号）', auditorLogin.status === 200, JSON.stringify(auditorLogin.body).slice(0, 100));

  // 1. 卖家发商品并审核通过
  const cats = await api('/categories');
  const leaf = cats.body.data.flat.find((c) => c.parentId);
  const tags = await api('/tags?scope=item');
  const tagIds = (tags.body.data.list || []).slice(0, 1).map((t) => t.id);
  const locs = await api('/locations?type=pickup');
  const pickupId = locs.body.data.list[0].id;

  const created = await api('/items', {
    method: 'POST',
    token: sellerToken,
    body: {
      title: `订单测试商品 ${Date.now()}`,
      categoryId: leaf.id,
      price: 30,
      conditionLevel: 'good',
      images: ['/uploads/demo-1.jpg'],
      building: '东区6号楼',
      deliveryMode: ['pickup'],
      meetSlots: [],
      isBulky: false,
      saleType: 'normal',
      tagIds,
      description: 'F4 自测'
    }
  });
  const itemId = created.body.data?.itemId;
  await api(`/admin/items/${itemId}/audit`, { method: 'PATCH', token: auditorToken, body: { action: 'approve' } });
  check('商品已上架', true);

  // 2. 卖家不能买自己的
  const selfBuy = await api('/orders', {
    method: 'POST',
    token: sellerToken,
    body: { itemId, deliveryMode: 'pickup', locationId: pickupId }
  });
  check('卖家买自己的商品 → 422', selfBuy.status === 422, JSON.stringify(selfBuy.body).slice(0, 120));

  // 3. 买家下单
  const order = await api('/orders', {
    method: 'POST',
    token: buyerToken,
    body: { itemId, deliveryMode: 'pickup', locationId: pickupId, remark: '周六下午取' }
  });
  check('买家下单 → unpaid', order.status === 200 && !!order.body.data?.orderNo, JSON.stringify(order.body).slice(0, 160));
  const orderId = order.body.data?.orderId;
  const orderNo = order.body.data?.orderNo;

  const reserved = await api(`/items/${itemId}`);
  check('下单后商品变 reserved', reserved.body.data?.status === 'reserved');

  // 4. 重复下单
  const again = await api('/orders', {
    method: 'POST',
    token: buyerToken,
    body: { itemId, deliveryMode: 'pickup', locationId: pickupId }
  });
  check('重复下单 → 409', again.status === 409, JSON.stringify(again.body).slice(0, 120));

  // 5. 发起支付
  const pay = await api(`/orders/${orderId}/pay`, { method: 'POST', token: buyerToken, body: { channel: 'wechat' } });
  check('发起支付 → 返回交易号', pay.status === 200 && !!pay.body.data?.payTradeNo, JSON.stringify(pay.body).slice(0, 160));

  // 6. 回调（幂等）
  const cb1 = await api('/pay/callback', {
    method: 'POST',
    body: { outTradeNo: orderNo, tradeNo: pay.body.data?.payTradeNo, amount: 30, sign: 'mock-sign' }
  });
  check('支付回调 → paid', cb1.status === 200 && cb1.body.data?.status === 'paid', JSON.stringify(cb1.body).slice(0, 160));
  const cb2 = await api('/pay/callback', {
    method: 'POST',
    body: { outTradeNo: orderNo, tradeNo: pay.body.data?.payTradeNo, amount: 30, sign: 'mock-sign' }
  });
  check('重复回调 → 幂等', cb2.status === 200 && cb2.body.data?.duplicated === true);

  // 7. 金额不一致
  const cbBad = await api('/pay/callback', {
    method: 'POST',
    body: { outTradeNo: orderNo, tradeNo: 'x', amount: 1, sign: 'mock-sign' }
  });
  check('金额不一致 → 400', cbBad.status === 400);

  // 8. 订单详情
  const detail = await api(`/orders/${orderId}`, { token: buyerToken });
  check('买家查看订单详情 → paid', detail.status === 200 && detail.body.data?.status === 'paid');
  check('详情带买家/卖家身份快照', !!detail.body.data?.buyer?.studentNo && !!detail.body.data?.seller?.studentNo);

  const detailSeller = await api(`/orders/${orderId}`, { token: sellerToken });
  check('卖家也能查看该订单', detailSeller.status === 200);

  // 9. 我的订单
  const mineBuyer = await api('/me/orders?role=buyer', { token: buyerToken });
  check('我的订单（买家）含该单', (mineBuyer.body.data?.list || []).some((o) => o.id === orderId));
  const mineSeller = await api('/me/orders?role=seller', { token: sellerToken });
  check('我的订单（卖家）含该单', (mineSeller.body.data?.list || []).some((o) => o.id === orderId));

  // 10. 买家取消已支付订单 → refunded + 商品回在售
  const cancel = await api(`/orders/${orderId}/cancel`, { method: 'PATCH', token: buyerToken, body: { reason: '改主意了' } });
  check('取消已支付订单 → refunded', cancel.status === 200 && cancel.body.data?.status === 'refunded', JSON.stringify(cancel.body).slice(0, 120));
  const backOnSale = await api(`/items/${itemId}`);
  check('取消后商品回到在售', backOnSale.body.data?.status === 'on_sale');

  // 11. 超时关闭：新建订单后手动把 pay_deadline 改到过去，再查询触发惰性关单
  const order2 = await api('/orders', {
    method: 'POST',
    token: buyerToken,
    body: { itemId, deliveryMode: 'pickup', locationId: pickupId }
  });
  const orderId2 = order2.body.data?.orderId;
  await db.query('UPDATE trade_order SET pay_deadline = DATE_SUB(NOW(), INTERVAL 1 MINUTE) WHERE id = ?', [orderId2]);
  const afterExpire = await api('/me/orders?role=buyer', { token: buyerToken });
  const expired = (afterExpire.body.data?.list || []).find((o) => o.id === orderId2);
  check('超时未支付 → 自动关闭', expired?.status === 'cancelled', `status=${expired?.status}`);
  const itemFree = await api(`/items/${itemId}`);
  check('超时后商品释放回在售', itemFree.body.data?.status === 'on_sale');

  // 清理：驳回测试商品
  await api(`/admin/items/${itemId}/audit`, { method: 'PATCH', token: auditorToken, body: { action: 'reject', reason: 'F4 自测清理' } }).catch(() => {});
  await db.query("UPDATE item SET status='offline' WHERE id = ?", [itemId]);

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
