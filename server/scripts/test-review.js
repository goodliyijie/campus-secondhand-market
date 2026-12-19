// [AI-GENERATED] 审核员测试密码统一为 auditor@12345 由 AI 修改。
/**
 * 评价与信用自测（F7）：完成→评价→口碑重算→信用流水；取消/爽约扣分
 * 用法：node scripts/test-review.js
 */
import 'dotenv/config';
import mysql from 'mysql2/promise';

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

async function publishAndApprove(sellerToken, auditorToken, title, deliveryMode = ['pickup']) {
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
      price: 50,
      conditionLevel: 'good',
      images: ['/uploads/demo-1.jpg'],
      building: '东区6号楼',
      deliveryMode,
      meetSlots: [],
      isBulky: false,
      saleType: 'normal',
      tagIds,
      description: 'F7 自测'
    }
  });
  const itemId = created.body.data?.itemId;
  await api(`/admin/items/${itemId}/audit`, { method: 'PATCH', token: auditorToken, body: { action: 'approve' } });
  return itemId;
}

async function fullDeal(sellerToken, buyerToken, auditorToken, pickupId, title) {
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
    body: { outTradeNo: order.body.data?.orderNo, tradeNo: pay.body.data?.payTradeNo, amount: 50, sign: 'mock' }
  });
  await api(`/orders/${orderId}/confirm`, { method: 'PATCH', token: sellerToken });
  await api(`/orders/${orderId}/deliver`, {
    method: 'PATCH',
    token: sellerToken,
    body: { photoUrl: '/uploads/deliver-3.jpg' }
  });
  const detail = await api(`/orders/${orderId}`, { token: buyerToken });
  await api(`/orders/${orderId}/complete`, {
    method: 'PATCH',
    token: buyerToken,
    body: { tradeCode: detail.body.data?.tradeCode }
  });
  return { itemId, orderId };
}

async function main() {
  const seller = await api('/auth/login', { method: 'POST', body: SELLER });
  const buyer = await api('/auth/login', { method: 'POST', body: BUYER });
  const auditor = await api('/auth/login', { method: 'POST', body: AUDITOR });
  check(
    '三个账号登录',
    !!seller.body.data?.accessToken && !!buyer.body.data?.accessToken && !!auditor.body.data?.accessToken
  );
  const sellerToken = seller.body.data.accessToken;
  const buyerToken = buyer.body.data.accessToken;
  const auditorToken = auditor.body.data.accessToken;

  const pickupId = (await api('/locations?type=pickup')).body.data.list[0].id;

  // 记录起始信用分
  const buyerBefore = await api('/me/credit', { token: buyerToken });
  const sellerBefore = await api('/me/credit', { token: sellerToken });
  const buyerStart = buyerBefore.body.data.score;
  const sellerStart = sellerBefore.body.data.score;

  // 完成一单
  const { itemId, orderId } = await fullDeal(
    sellerToken,
    buyerToken,
    auditorToken,
    pickupId,
    `F7 评价商品 ${Date.now()}`
  );

  // 信用 +2
  const buyerAfterDeal = await api('/me/credit', { token: buyerToken });
  const sellerAfterDeal = await api('/me/credit', { token: sellerToken });
  check('完成后买家 +2', buyerAfterDeal.body.data.score === buyerStart + 2, `${buyerStart} → ${buyerAfterDeal.body.data.score}`);
  check('完成后卖家 +2', sellerAfterDeal.body.data.score === sellerStart + 2, `${sellerStart} → ${sellerAfterDeal.body.data.score}`);
  check('流水记录了完成交易', (buyerAfterDeal.body.data.list || []).some((l) => l.reason === 'trade_completed'));

  // 订单详情 canReview
  const orderDetail = await api(`/orders/${orderId}`, { token: buyerToken });
  check('完成后可评价', orderDetail.body.data?.canReview === true);

  // 评价标签
  const reviewTags = await api('/tags?scope=review');
  const reviewTagIds = (reviewTags.body.data.list || []).slice(0, 2).map((t) => t.id);
  check('评价标签字典可用', reviewTagIds.length === 2);

  // 卖家不能评价
  const sellerReview = await api(`/orders/${orderId}/review`, {
    method: 'POST',
    token: sellerToken,
    body: { rating: 5 }
  });
  check('卖家不能评价 → 403', sellerReview.status === 403, JSON.stringify(sellerReview.body).slice(0, 100));

  // 非法评分
  const badRating = await api(`/orders/${orderId}/review`, { method: 'POST', token: buyerToken, body: { rating: 9 } });
  check('评分越界 → 400', badRating.status === 400);

  // 正常评价
  const review = await api(`/orders/${orderId}/review`, {
    method: 'POST',
    token: buyerToken,
    body: { rating: 5, content: '成色与描述一致，卖家很好沟通', tagIds: reviewTagIds }
  });
  check('提交评价成功', review.status === 200 && review.body.data?.reviewId > 0, JSON.stringify(review.body).slice(0, 120));

  // 重复评价
  const dup = await api(`/orders/${orderId}/review`, { method: 'POST', token: buyerToken, body: { rating: 4 } });
  check('重复评价 → 409', dup.status === 409);

  // 口碑重算
  const [userRow] = await db.query('SELECT rating_bayes, rating_count FROM user WHERE student_no = ?', [SELLER.studentNo]);
  check('口碑分已重算', Number(userRow[0].rating_count) >= 1 && Number(userRow[0].rating_bayes) > 4.2, JSON.stringify(userRow[0]));

  // 公开评价列表
  const [[sellerRow]] = await db.query('SELECT id FROM user WHERE student_no = ?', [SELLER.studentNo]);
  const sellerId = sellerRow.id;
  const publicReviews = await api(`/users/${sellerId}/reviews`);
  check('公开评价列表可见', publicReviews.status === 200 && (publicReviews.body.data.list || []).length >= 1);
  check('评价带标签', (publicReviews.body.data.list[0]?.tags || []).length === 2, JSON.stringify(publicReviews.body.data.list[0]?.tags));

  // 已评价后 canReview 变 false
  const afterReview = await api(`/orders/${orderId}`, { token: buyerToken });
  check('评价后 canReview=false', afterReview.body.data?.canReview === false && afterReview.body.data?.reviewed === true);

  // ===== 已确认后取消：买家 −3 =====
  const item2 = await publishAndApprove(sellerToken, auditorToken, `F7 取消商品 ${Date.now()}`);
  const order2 = await api('/orders', {
    method: 'POST',
    token: buyerToken,
    body: { itemId: item2, deliveryMode: 'pickup', locationId: pickupId }
  });
  const orderId2 = order2.body.data?.orderId;
  const pay2 = await api(`/orders/${orderId2}/pay`, { method: 'POST', token: buyerToken, body: { channel: 'wechat' } });
  await api('/pay/callback', {
    method: 'POST',
    body: { outTradeNo: order2.body.data?.orderNo, tradeNo: pay2.body.data?.payTradeNo, amount: 50, sign: 'mock' }
  });
  await api(`/orders/${orderId2}/confirm`, { method: 'PATCH', token: sellerToken });

  const beforeCancel = (await api('/me/credit', { token: buyerToken })).body.data.score;
  const cancel = await api(`/orders/${orderId2}/cancel`, {
    method: 'PATCH',
    token: buyerToken,
    body: { reason: '临时有事' }
  });
  const afterCancel = (await api('/me/credit', { token: buyerToken })).body.data.score;
  check('已确认后买家取消 → refunded', cancel.status === 200 && cancel.body.data?.status === 'refunded');
  check('买家取消 −3', afterCancel === beforeCancel - 3, `${beforeCancel} → ${afterCancel}`);

  // ===== 48h 爽约：买家 −5 =====
  const item3 = await publishAndApprove(sellerToken, auditorToken, `F7 爽约商品 ${Date.now()}`);
  const order3 = await api('/orders', {
    method: 'POST',
    token: buyerToken,
    body: { itemId: item3, deliveryMode: 'pickup', locationId: pickupId }
  });
  const orderId3 = order3.body.data?.orderId;
  const pay3 = await api(`/orders/${orderId3}/pay`, { method: 'POST', token: buyerToken, body: { channel: 'wechat' } });
  await api('/pay/callback', {
    method: 'POST',
    body: { outTradeNo: order3.body.data?.orderNo, tradeNo: pay3.body.data?.payTradeNo, amount: 50, sign: 'mock' }
  });
  await api(`/orders/${orderId3}/confirm`, { method: 'PATCH', token: sellerToken });
  await api(`/orders/${orderId3}/deliver`, { method: 'PATCH', token: sellerToken, body: { photoUrl: '/uploads/deliver-4.jpg' } });

  const beforeNoShow = (await api('/me/credit', { token: buyerToken })).body.data.score;
  await db.query('UPDATE trade_order SET pickup_deadline = DATE_SUB(NOW(), INTERVAL 1 MINUTE) WHERE id = ?', [orderId3]);
  await api('/me/orders?role=buyer', { token: buyerToken }); // 触发惰性超时
  const afterNoShow = (await api('/me/credit', { token: buyerToken })).body.data.score;
  check('48h 未取件买家 −5', afterNoShow === beforeNoShow - 5, `${beforeNoShow} → ${afterNoShow}`);

  const creditList = await api('/me/credit', { token: buyerToken });
  check('流水含爽约记录', (creditList.body.data.list || []).some((l) => l.reason === 'pickup_no_show'));
  check('信用分在 0–120 之间', creditList.body.data.score >= 0 && creditList.body.data.score <= 120);

  // 清理
  await db.query("UPDATE item SET status = 'offline' WHERE id IN (?, ?, ?)", [itemId, item2, item3]);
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
