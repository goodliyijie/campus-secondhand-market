// [AI-GENERATED] 审核员测试密码统一为 auditor@12345 由 AI 修改。
/**
 * 异常与超时自测（F6）：卖家 24h 不确认自动退款、取件码 5 次锁定 30 分钟
 * 用法：node scripts/test-timeout.js
 */
import 'dotenv/config';
import mysql from 'mysql2/promise';

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const API = `${BASE}/api`;

const SELLER = { studentNo: '20261201001', password: 'student@123' };
const BUYER = { studentNo: '20261201003', password: 'Test@12345' };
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

async function publishAndApprove(sellerToken, auditorToken, title) {
  const cats = await api('/categories');
  const leaf = cats.body.data.flat.find((c) => c.parentId);
  const created = await api('/items', {
    method: 'POST',
    token: sellerToken,
    body: {
      title,
      categoryId: leaf.id,
      price: 20,
      conditionLevel: 'good',
      images: ['/uploads/demo-1.jpg'],
      building: '东区6号楼',
      deliveryMode: ['pickup'],
      meetSlots: [],
      isBulky: false,
      saleType: 'normal',
      tagIds: [],
      description: 'F6 自测'
    }
  });
  const itemId = created.body.data?.itemId;
  await api(`/admin/items/${itemId}/audit`, { method: 'PATCH', token: auditorToken, body: { action: 'approve' } });
  return itemId;
}

async function createPaidOrder(sellerToken, buyerToken, auditorToken, pickupId, title) {
  const itemId = await publishAndApprove(sellerToken, auditorToken, title);
  const order = await api('/orders', {
    method: 'POST',
    token: buyerToken,
    body: { itemId, deliveryMode: 'pickup', locationId: pickupId }
  });
  const orderId = order.body.data?.orderId;
  const pay = await api(`/orders/${orderId}/pay`, { method: 'POST', token: buyerToken, body: { channel: 'wechat' } });
  await api('/pay/callback', {
    method: 'POST',
    body: { outTradeNo: order.body.data?.orderNo, tradeNo: pay.body.data?.payTradeNo, amount: 20, sign: 'mock' }
  });
  return { itemId, orderId };
}

async function main() {
  const seller = await api('/auth/login', { method: 'POST', body: SELLER });
  const buyer = await api('/auth/login', { method: 'POST', body: BUYER });
  const auditor = await api('/auth/login', { method: 'POST', body: AUDITOR });
  const sellerToken = seller.body.data?.accessToken;
  const buyerToken = buyer.body.data?.accessToken;
  const auditorToken = auditor.body.data?.accessToken;
  check('三个账号登录', !!sellerToken && !!buyerToken && !!auditorToken);

  const pickupId = (await api('/locations?type=pickup')).body.data.list[0].id;

  // ===== 1. 卖家 24h 未确认 =====
  const { itemId, orderId } = await createPaidOrder(
    sellerToken,
    buyerToken,
    auditorToken,
    pickupId,
    `F6 超时商品 ${Date.now()}`
  );
  check('订单已支付', (await api(`/orders/${orderId}`, { token: buyerToken })).body.data?.status === 'paid');

  await db.query('UPDATE trade_order SET paid_at = DATE_SUB(NOW(), INTERVAL 25 HOUR) WHERE id = ?', [orderId]);
  const afterExpire = await api(`/orders/${orderId}`, { token: buyerToken });
  check('24h 未确认 → refunded', afterExpire.body.data?.status === 'refunded', `status=${afterExpire.body.data?.status}`);
  check('退款原因 confirm_timeout', afterExpire.body.data?.refundReason === 'confirm_timeout');

  const itemAfter = await api(`/items/${itemId}`);
  check('商品回到在售', itemAfter.body.data?.status === 'on_sale', `status=${itemAfter.body.data?.status}`);

  // ===== 2. 交割码锁定 =====
  const deal = await createPaidOrder(sellerToken, buyerToken, auditorToken, pickupId, `F6 锁定商品 ${Date.now()}`);
  await api(`/orders/${deal.orderId}/confirm`, { method: 'PATCH', token: sellerToken });
  await api(`/orders/${deal.orderId}/deliver`, {
    method: 'PATCH',
    token: sellerToken,
    body: { photoUrl: '/uploads/deliver-5.jpg' }
  });

  const detail = await api(`/orders/${deal.orderId}`, { token: buyerToken });
  const realCode = detail.body.data?.tradeCode;
  check('买家拿到正确取件码', /^\d{6}$/.test(String(realCode)), `code=${realCode}`);

  const wrongCode = String((Number(realCode) + 1) % 1000000).padStart(6, '0');
  const statuses = [];
  for (let i = 0; i < 5; i += 1) {
    const res = await api(`/orders/${deal.orderId}/complete`, {
      method: 'PATCH',
      token: buyerToken,
      body: { tradeCode: wrongCode }
    });
    statuses.push(res.status);
  }
  check('前 4 次错误 → 422', statuses.slice(0, 4).every((s) => s === 422), statuses.join(','));
  check('第 5 次 → 429 锁定', statuses[4] === 429, statuses.join(','));

  const lockedCorrect = await api(`/orders/${deal.orderId}/complete`, {
    method: 'PATCH',
    token: buyerToken,
    body: { tradeCode: realCode }
  });
  check('锁定期内正确码也拒绝 → 429', lockedCorrect.status === 429, JSON.stringify(lockedCorrect.body).slice(0, 120));

  const [lockRow] = await db.query('SELECT trade_code_attempts, trade_code_locked_until FROM trade_order WHERE id = ?', [
    deal.orderId
  ]);
  check('锁定时间已写入', lockRow[0].trade_code_locked_until !== null);
  check('锁定后计数归零', Number(lockRow[0].trade_code_attempts) === 0);

  await db.query('UPDATE trade_order SET trade_code_locked_until = DATE_SUB(NOW(), INTERVAL 1 MINUTE) WHERE id = ?', [
    deal.orderId
  ]);
  const unlocked = await api(`/orders/${deal.orderId}/complete`, {
    method: 'PATCH',
    token: buyerToken,
    body: { tradeCode: realCode }
  });
  check('锁定到期后可正常核销', unlocked.status === 200 && unlocked.body.data?.status === 'completed', JSON.stringify(unlocked.body).slice(0, 120));

  // 清理
  await db.query("UPDATE item SET status = 'offline' WHERE id IN (?, ?)", [itemId, deal.itemId]);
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
