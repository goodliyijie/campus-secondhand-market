import crypto from 'node:crypto';
import { query, queryOne, withTransaction } from '../../db/pool.js';
import { AppError, CODES } from '../../utils/errors.js';
import { applyCredit } from '../../utils/credit.js';
import { settleOrderCompleted } from '../review/review.service.js';

const PAY_WINDOW_MINUTES = 15;
const MAX_UNPAID = 3;
const SELLER_INACTIVE_DAYS = 7;

const pad = (value, length = 2) => String(value).padStart(length, '0');

/** 订单号：yyyyMMddHHmmss + 4 位随机（18 位，便于人工核对） */
function genOrderNo() {
  const now = new Date();
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(
    now.getMinutes()
  )}${pad(now.getSeconds())}`;
  return `${stamp}${pad(crypto.randomInt(0, 10000), 4)}`;
}

const toOrder = (row, extra = {}) => ({
  id: row.id,
  orderNo: row.order_no,
  itemId: row.item_id,
  buyerId: row.buyer_id,
  sellerId: row.seller_id,
  deliveryMode: row.delivery_mode,
  locationId: row.location_id,
  locationName: row.location_name || null,
  meetTimeStart: row.meet_time_start,
  meetTimeEnd: row.meet_time_end,
  amount: Number(row.amount),
  status: row.status,
  payDeadline: row.pay_deadline,
  paidAt: row.paid_at,
  confirmedAt: row.confirmed_at,
  deliveredAt: row.delivered_at,
  completedAt: row.completed_at,
  refundedAt: row.refunded_at,
  refundReason: row.refund_reason,
  cancelReason: row.cancel_reason,
  remark: row.remark,
  createdAt: row.created_at,
  item: {
    id: row.item_id,
    title: row.item_title,
    cover: safeFirstImage(row.item_images),
    status: row.item_status
  },
  seller: {
    id: row.seller_id,
    nickname: row.seller_nickname,
    studentNo: row.seller_student_no,
    creditScore: row.seller_credit
  },
  buyer: {
    id: row.buyer_id,
    nickname: row.buyer_nickname,
    studentNo: row.buyer_student_no,
    creditScore: row.buyer_credit
  },
  ...extra
});

function safeFirstImage(raw) {
  try {
    const images = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(images) && images.length ? images[0] : null;
  } catch {
    return null;
  }
}

/**
 * 惰性超时处理（文档 4.6）：
 * 1) 未支付超过 15 分钟 → 关闭订单并释放商品
 * 2) 商品锁已过期且无有效订单 → 回到在售
 * 由订单查询入口调用，避免依赖定时任务才能演示。
 */
export async function expireStaleOrders() {
  // 先关闭超时订单，再释放商品：否则商品释放的 NOT EXISTS 条件会被未关闭的订单挡住
  await query(
    `UPDATE trade_order
        SET status = 'cancelled',
            cancel_reason = '支付超时自动关闭',
            refund_reason = 'pay_timeout'
      WHERE status = 'unpaid' AND pay_deadline < NOW()`
  );

  // 商品释放以「是否还有有效订单」为准，而不是等锁到期（订单关闭后应立即可售）
  await query(
    `UPDATE item i
        SET i.status = 'on_sale', i.reserved_until = NULL
      WHERE i.status = 'reserved'
        AND NOT EXISTS (
          SELECT 1 FROM trade_order o
           WHERE o.item_id = i.id AND o.status IN ('unpaid','paid','confirmed','delivered')
        )`
  );

  // 卖家 24 小时未确认：自动退款关闭，商品回到在售（文档 4.6）
  const unconfirmed = await query(
    `SELECT id, item_id FROM trade_order
      WHERE status = 'paid' AND paid_at IS NOT NULL AND paid_at < DATE_SUB(NOW(), INTERVAL 24 HOUR)`
  );
  for (const row of unconfirmed) {
    await withTransaction(async (conn) => {
      await conn.query(
        `UPDATE trade_order
            SET status = 'refunded', refunded_at = NOW(), refund_reason = 'confirm_timeout',
                cancel_reason = '卖家 24 小时未确认，系统自动退款'
          WHERE id = ? AND status = 'paid'`,
        [row.id]
      );
      await conn.query(
        `UPDATE item SET status = 'on_sale', reserved_until = NULL WHERE id = ? AND status = 'reserved'`,
        [row.item_id]
      );
    });
  }

  // 自提 48 小时未取件：退款关闭，商品保持可售并记录寄存点位（文档 4.5 / 4.6）
  const stale = await query(
    `SELECT id, item_id, location_id, buyer_id FROM trade_order
      WHERE status = 'delivered' AND pickup_deadline < NOW()`
  );
  for (const row of stale) {
    await withTransaction(async (conn) => {
      await conn.query(
        `UPDATE trade_order
            SET status = 'refunded', refunded_at = NOW(), refund_reason = 'pickup_timeout',
                cancel_reason = '买家超时未取件'
          WHERE id = ? AND status = 'delivered'`,
        [row.id]
      );
      await conn.query(
        `UPDATE item
            SET status = 'on_sale', storage_location_id = ?, stored_at = NOW(), reserved_until = NULL
          WHERE id = ? AND status = 'reserved'`,
        [row.location_id, row.item_id]
      );
      // 买家爽约 −5（文档 5.3）
      await applyCredit(conn, {
        userId: row.buyer_id,
        delta: -5,
        reason: 'pickup_no_show',
        refType: 'order',
        refId: row.id,
        remark: '48 小时内未取件'
      });
    });
  }
}

/** 创建订单：事务内锁商品，防超卖（文档 4.4.1） */
export async function createOrder(buyer, payload) {
  const { itemId, deliveryMode, locationId, meetTimeStart, meetTimeEnd, remark } = payload;

  return withTransaction(async (conn) => {
    const [items] = await conn.query('SELECT * FROM item WHERE id = ? FOR UPDATE', [itemId]);
    if (!items.length) throw new AppError(404, CODES.ITEM_NOT_FOUND, '商品不存在');
    const item = items[0];

    if (item.status !== 'on_sale') {
      throw new AppError(409, CODES.ORDER_ITEM_UNAVAILABLE, '手慢了，该商品已被预订或售出');
    }
    if (item.seller_id === buyer.id) {
      throw new AppError(422, CODES.ORDER_DELIVERY_INVALID, '不能购买自己发布的商品');
    }

    const modes = String(item.delivery_mode || '')
      .split(',')
      .filter(Boolean);
    if (!modes.includes(deliveryMode)) {
      throw new AppError(422, CODES.ORDER_DELIVERY_INVALID, '该商品不支持所选交割方式');
    }
    if (item.is_bulky && deliveryMode === 'pickup') {
      throw new AppError(422, CODES.ORDER_DELIVERY_INVALID, '大件商品不支持自提点，请选择当面交付');
    }

    const [locations] = await conn.query('SELECT id, type, status FROM location WHERE id = ?', [locationId]);
    if (!locations.length || locations[0].status !== 'active') {
      throw new AppError(422, CODES.ORDER_DELIVERY_INVALID, '地点不存在或已停用');
    }
    if (locations[0].type !== deliveryMode) {
      throw new AppError(422, CODES.ORDER_DELIVERY_INVALID, '地点类型与交割方式不匹配');
    }

    const [sellers] = await conn.query(
      'SELECT id, student_no, real_name, status, last_active_at FROM user WHERE id = ?',
      [item.seller_id]
    );
    const seller = sellers[0];
    if (!seller || seller.status !== 'active') {
      throw new AppError(422, CODES.ORDER_SELLER_INACTIVE, '卖家账号不可用');
    }
    const inactiveDays = seller.last_active_at
      ? (Date.now() - new Date(seller.last_active_at).getTime()) / 86400000
      : 999;
    if (inactiveDays >= SELLER_INACTIVE_DAYS) {
      throw new AppError(422, CODES.ORDER_SELLER_INACTIVE, '卖家近期未上线，暂不可预约');
    }

    const [unpaid] = await conn.query(
      `SELECT COUNT(*) AS total FROM trade_order
        WHERE buyer_id = ? AND status = 'unpaid' AND pay_deadline > NOW()`,
      [buyer.id]
    );
    if (Number(unpaid[0].total) >= MAX_UNPAID) {
      throw new AppError(429, CODES.ORDER_LIMIT, `最多同时保留 ${MAX_UNPAID} 笔未支付订单，请先处理`);
    }

    const [buyers] = await conn.query('SELECT student_no, real_name FROM user WHERE id = ?', [buyer.id]);
    const buyerRow = buyers[0];

    const orderNo = genOrderNo();
    await conn.query(
      `UPDATE item
          SET status = 'reserved', reserved_until = DATE_ADD(NOW(), INTERVAL ? MINUTE)
        WHERE id = ?`,
      [PAY_WINDOW_MINUTES, itemId]
    );

    const [result] = await conn.query(
      `INSERT INTO trade_order
         (order_no, item_id, buyer_id, seller_id, delivery_mode, location_id,
          meet_time_start, meet_time_end, amount, status, pay_deadline, remark,
          buyer_student_no, buyer_name, seller_student_no, seller_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'unpaid', DATE_ADD(NOW(), INTERVAL ? MINUTE), ?, ?, ?, ?, ?)`,
      [
        orderNo,
        itemId,
        buyer.id,
        item.seller_id,
        deliveryMode,
        locationId,
        meetTimeStart || null,
        meetTimeEnd || null,
        item.price,
        PAY_WINDOW_MINUTES,
        remark || null,
        buyerRow?.student_no || '',
        buyerRow?.real_name || '',
        seller.student_no || '',
        seller.real_name || ''
      ]
    );

    const [created] = await conn.query('SELECT pay_deadline FROM trade_order WHERE id = ?', [result.insertId]);

    return {
      orderId: result.insertId,
      orderNo,
      amount: Number(item.price),
      payDeadline: created[0].pay_deadline
    };
  });
}

/** 发起模拟支付：只登记渠道与流水号，真正置 paid 由回调完成 */
export async function payOrder(buyerId, orderId, channel = 'wechat') {
  await expireStaleOrders();

  const order = await queryOne('SELECT * FROM trade_order WHERE id = ?', [orderId]);
  if (!order) throw new AppError(404, CODES.ORDER_NOT_FOUND, '订单不存在');
  if (order.buyer_id !== buyerId) throw new AppError(403, CODES.ORDER_FORBIDDEN, '只能支付自己的订单');
  if (order.status !== 'unpaid') {
    throw new AppError(409, CODES.ORDER_STATUS_CONFLICT, '该订单当前不可支付', { status: order.status });
  }

  const payTradeNo = `MOCK${Date.now()}${pad(crypto.randomInt(0, 1000), 3)}`;
  await query(
    `UPDATE trade_order SET pay_channel = ?, pay_trade_no = ? WHERE id = ? AND status = 'unpaid'`,
    [channel === 'alipay' ? 'alipay' : 'wechat', payTradeNo, orderId]
  );

  return {
    orderId,
    orderNo: order.order_no,
    amount: Number(order.amount),
    payTradeNo,
    channel: channel === 'alipay' ? 'alipay' : 'wechat',
    expireAt: order.pay_deadline
  };
}

/**
 * 模拟支付网关回调（文档 4.4.2）
 * 幂等：以 order_no + status='unpaid' 作为更新条件，影响行数 0 视为已处理
 */
export async function handlePayCallback({ outTradeNo, tradeNo, amount, sign }) {
  const orderNo = String(outTradeNo || '').trim();
  if (!orderNo || !sign) {
    throw new AppError(400, CODES.PAY_SIGN_INVALID, '回调参数不完整');
  }

  const order = await queryOne('SELECT * FROM trade_order WHERE order_no = ?', [orderNo]);
  if (!order) throw new AppError(404, CODES.ORDER_NOT_FOUND, '订单不存在');

  if (Number(amount) !== Number(order.amount)) {
    throw new AppError(400, CODES.PAY_SIGN_INVALID, '回调金额与订单金额不一致');
  }

  const result = await query(
    `UPDATE trade_order
        SET status = 'paid', paid_at = NOW(), pay_trade_no = COALESCE(?, pay_trade_no)
      WHERE id = ? AND status = 'unpaid'`,
    [tradeNo || null, order.id]
  );

  if (result.affectedRows === 0) {
    const latest = await queryOne('SELECT status FROM trade_order WHERE id = ?', [order.id]);
    if (latest?.status === 'paid') {
      return { orderNo, status: 'paid', duplicated: true };
    }
    throw new AppError(409, CODES.ORDER_STATUS_CONFLICT, '订单状态不允许支付', { status: latest?.status });
  }

  return { orderNo, status: 'paid', duplicated: false };
}

/** 订单详情：仅买卖双方与管理员可见 */
export async function getOrder(orderId, viewer) {
  await expireStaleOrders();

  const row = await queryOne(
    `SELECT o.*, i.title AS item_title, i.images AS item_images, i.status AS item_status,
            l.name AS location_name,
            s.nickname AS seller_nickname, s.credit_score AS seller_credit,
            b.nickname AS buyer_nickname, b.credit_score AS buyer_credit
       FROM trade_order o
       JOIN item i ON i.id = o.item_id
       JOIN location l ON l.id = o.location_id
       JOIN user s ON s.id = o.seller_id
       JOIN user b ON b.id = o.buyer_id
      WHERE o.id = ?`,
    [orderId]
  );
  if (!row) throw new AppError(404, CODES.ORDER_NOT_FOUND, '订单不存在');

  const isParticipant = viewer.id === row.buyer_id || viewer.id === row.seller_id;
  if (!isParticipant && viewer.role !== 'admin') {
    throw new AppError(403, CODES.ORDER_FORBIDDEN, '只能查看与自己相关的订单');
  }

  const isBuyer = viewer.id === row.buyer_id;
  const canCancel = ['unpaid', 'paid'].includes(row.status) && isParticipant;

  // 交割码可见性：自提在投递后、面交在确认后，且只对买家展示（文档 4.4.3）
  const codeVisible =
    isBuyer &&
    (row.status === 'completed' ||
      (row.delivery_mode === 'pickup' ? row.status === 'delivered' : row.status === 'confirmed'));

  // 是否可评价：买家 + 已完成 + 7 天内 + 未评价过
  let reviewed = false;
  let canReview = false;
  if (isBuyer && row.status === 'completed') {
    const existing = await queryOne('SELECT id FROM review WHERE order_id = ?', [orderId]);
    reviewed = !!existing;
    const withinWindow =
      !row.completed_at || Date.now() - new Date(row.completed_at).getTime() <= 7 * 86400000;
    canReview = !reviewed && withinWindow;
  }

  return toOrder(row, {
    isBuyer,
    canCancel,
    canPay: isBuyer && row.status === 'unpaid',
    tradeCode: codeVisible ? row.trade_code : null,
    canReview,
    reviewed
  });
}

/** 我的订单：role=buyer|seller */
export async function listMyOrders(userId, { role, status, page, pageSize }) {
  await expireStaleOrders();

  const column = role === 'seller' ? 'o.seller_id' : 'o.buyer_id';
  const where = [`${column} = ?`];
  const args = [userId];
  if (status && status !== 'all') {
    where.push('o.status = ?');
    args.push(status);
  }

  const rows = await query(
    `SELECT o.*, i.title AS item_title, i.images AS item_images, i.status AS item_status,
            l.name AS location_name,
            s.nickname AS seller_nickname, s.credit_score AS seller_credit,
            b.nickname AS buyer_nickname, b.credit_score AS buyer_credit
       FROM trade_order o
       JOIN item i ON i.id = o.item_id
       JOIN location l ON l.id = o.location_id
       JOIN user s ON s.id = o.seller_id
       JOIN user b ON b.id = o.buyer_id
      WHERE ${where.join(' AND ')}
      ORDER BY o.created_at DESC
      LIMIT ? OFFSET ?`,
    [...args, pageSize, (page - 1) * pageSize]
  );

  const [{ total }] = await query(
    `SELECT COUNT(*) AS total FROM trade_order o WHERE ${where.join(' AND ')}`,
    args
  );

  return {
    list: rows.map((row) => toOrder(row, { isBuyer: row.buyer_id === userId })),
    total: Number(total),
    page,
    pageSize
  };
}

/**
 * 取消订单（文档 4.6）
 * unpaid：买卖双方均可取消，商品回在售
 * 已支付未确认：买家取消记 buyer_cancel、卖家取消记 seller_cancel，均模拟退款
 * 信用扣分留到 F7 结算（TODO）
 */
export async function cancelOrder(userId, orderId, reason) {
  const order = await queryOne('SELECT * FROM trade_order WHERE id = ?', [orderId]);
  if (!order) throw new AppError(404, CODES.ORDER_NOT_FOUND, '订单不存在');
  if (userId !== order.buyer_id && userId !== order.seller_id) {
    throw new AppError(403, CODES.ORDER_FORBIDDEN, '只能取消自己参与的订单');
  }
  if (!['unpaid', 'paid', 'confirmed'].includes(order.status)) {
    throw new AppError(409, CODES.ORDER_STATUS_CONFLICT, '当前状态不允许取消', { status: order.status });
  }

  const isBuyer = userId === order.buyer_id;
  const note = String(reason || '').trim().slice(0, 100) || (isBuyer ? '买家取消' : '卖家取消');

  await withTransaction(async (conn) => {
    if (order.status === 'unpaid') {
      await conn.query(
        `UPDATE trade_order
            SET status = 'cancelled', cancel_by = ?, cancel_reason = ?, refund_reason = 'buyer_cancel'
          WHERE id = ? AND status = 'unpaid'`,
        [userId, note, orderId]
      );
    } else {
      await conn.query(
        `UPDATE trade_order
            SET status = 'refunded', refunded_at = NOW(), cancel_by = ?, cancel_reason = ?, refund_reason = ?
          WHERE id = ? AND status = ?`,
        [userId, note, isBuyer ? 'buyer_cancel' : 'seller_cancel', orderId, order.status]
      );
    }

    // 释放商品（只有仍是 reserved 才回滚，避免覆盖已售出的状态）
    await conn.query(
      `UPDATE item SET status = 'on_sale', reserved_until = NULL WHERE id = ? AND status = 'reserved'`,
      [order.item_id]
    );

    // 已确认后取消才扣信用：买家 −3，卖家 −5（文档 5.3）
    if (order.status === 'confirmed') {
      await applyCredit(conn, {
        userId,
        delta: isBuyer ? -3 : -5,
        reason: isBuyer ? 'buyer_cancel' : 'seller_cancel',
        refType: 'order',
        refId: orderId,
        remark: isBuyer ? '交割前取消' : '卖家取消交易'
      });
    }
  });

  return { orderId, status: order.status === 'unpaid' ? 'cancelled' : 'refunded' };
}

/** 卖家确认接单：paid → confirmed，生成 6 位交割码（文档 4.4.3） */
export async function confirmOrder(sellerId, orderId) {
  const order = await queryOne('SELECT * FROM trade_order WHERE id = ?', [orderId]);
  if (!order) throw new AppError(404, CODES.ORDER_NOT_FOUND, '订单不存在');
  if (order.seller_id !== sellerId) {
    throw new AppError(403, CODES.ORDER_FORBIDDEN, '只有卖家可以确认接单');
  }
  if (order.status !== 'paid') {
    throw new AppError(409, CODES.ORDER_STATUS_CONFLICT, '只有已支付订单可以确认', { status: order.status });
  }

  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const result = await query(
    `UPDATE trade_order
        SET status = 'confirmed', confirmed_at = NOW(), trade_code = ?, trade_code_hash = ?, trade_code_attempts = 0
      WHERE id = ? AND status = 'paid'`,
    [code, crypto.createHash('sha256').update(code).digest('hex'), orderId]
  );
  if (result.affectedRows === 0) {
    throw new AppError(409, CODES.ORDER_STATUS_CONFLICT, '订单状态已变更，请刷新');
  }

  return { orderId, status: 'confirmed', deliveryMode: order.delivery_mode };
}

/** 卖家投递（仅自提）：confirmed → delivered，开始 48 小时取件倒计时 */
export async function deliverOrder(sellerId, orderId, { photoUrl, reuseLastPhoto }) {
  const order = await queryOne('SELECT * FROM trade_order WHERE id = ?', [orderId]);
  if (!order) throw new AppError(404, CODES.ORDER_NOT_FOUND, '订单不存在');
  if (order.seller_id !== sellerId) {
    throw new AppError(403, CODES.ORDER_FORBIDDEN, '只有卖家可以投递');
  }
  if (order.delivery_mode !== 'pickup') {
    throw new AppError(422, CODES.ORDER_DELIVERY_INVALID, '当面交付无需投递，请直接与买家见面核销');
  }
  if (order.status !== 'confirmed') {
    throw new AppError(409, CODES.ORDER_STATUS_CONFLICT, '只有待交割订单可以投递', { status: order.status });
  }

  const photo = reuseLastPhoto ? order.delivered_photo : String(photoUrl || '').trim();
  if (!photo) {
    throw new AppError(422, CODES.ORDER_RULE_VIOLATION, '请上传投递照片作为交付凭证', { field: 'photoUrl' });
  }

  const result = await query(
    `UPDATE trade_order
        SET status = 'delivered', delivered_at = NOW(), delivered_photo = ?,
            pickup_deadline = DATE_ADD(NOW(), INTERVAL 48 HOUR)
      WHERE id = ? AND status = 'confirmed'`,
    [photo, orderId]
  );
  if (result.affectedRows === 0) {
    throw new AppError(409, CODES.ORDER_STATUS_CONFLICT, '订单状态已变更，请刷新');
  }

  const [row] = await query('SELECT pickup_deadline FROM trade_order WHERE id = ?', [orderId]);
  return { orderId, status: 'delivered', pickupDeadline: row?.pickup_deadline };
}

/**
 * 核销交割码（文档 4.4.5）
 * 自提：买家在 delivered 状态下核销；面交：卖家在 confirmed 状态下核销买家出示的码
 */
export async function completeOrder(actorId, orderId, rawCode) {
  const order = await queryOne('SELECT * FROM trade_order WHERE id = ?', [orderId]);
  if (!order) throw new AppError(404, CODES.ORDER_NOT_FOUND, '订单不存在');

  const isBuyer = actorId === order.buyer_id;
  const isSeller = actorId === order.seller_id;
  if (!isBuyer && !isSeller) {
    throw new AppError(403, CODES.ORDER_FORBIDDEN, '只能操作自己参与的订单');
  }

  if (order.delivery_mode === 'pickup') {
    if (!isBuyer) throw new AppError(403, CODES.ORDER_FORBIDDEN, '自提订单由买家输入取件码核销');
    if (order.status !== 'delivered') {
      throw new AppError(409, CODES.ORDER_STATUS_CONFLICT, '商品尚未投递或订单已结束', { status: order.status });
    }
  } else {
    if (!isSeller) throw new AppError(403, CODES.ORDER_FORBIDDEN, '当面交付由卖家输入买家出示的交割码');
    if (order.status !== 'confirmed') {
      throw new AppError(409, CODES.ORDER_STATUS_CONFLICT, '订单不在待交割状态', { status: order.status });
    }
  }

  // 锁定检查：连续输错 5 次锁 30 分钟（文档 4.4.5）
  if (order.trade_code_locked_until && new Date(order.trade_code_locked_until) > new Date()) {
    const minutes = Math.ceil((new Date(order.trade_code_locked_until).getTime() - Date.now()) / 60000);
    throw new AppError(429, CODES.ORDER_LIMIT, `交割码错误次数过多，请 ${minutes} 分钟后再试`);
  }

  const code = String(rawCode || '').trim();
  if (!/^\d{6}$/.test(code)) {
    throw new AppError(400, CODES.INVALID_PARAMS, '请输入 6 位数字交割码', { field: 'tradeCode' });
  }

  const hash = crypto.createHash('sha256').update(code).digest('hex');
  if (hash !== order.trade_code_hash) {
    const attempts = order.trade_code_attempts + 1;
    if (attempts >= 5) {
      await query(
        `UPDATE trade_order
            SET trade_code_attempts = 0, trade_code_locked_until = DATE_ADD(NOW(), INTERVAL 30 MINUTE)
          WHERE id = ?`,
        [orderId]
      );
      throw new AppError(429, CODES.ORDER_LIMIT, '交割码连续输错 5 次，已锁定 30 分钟');
    }
    await query('UPDATE trade_order SET trade_code_attempts = ? WHERE id = ?', [attempts, orderId]);
    throw new AppError(422, CODES.ORDER_STATUS_CONFLICT, `交割码不正确，还可尝试 ${5 - attempts} 次`);
  }

  await withTransaction(async (conn) => {
    await conn.query(
      `UPDATE trade_order SET status = 'completed', completed_at = NOW() WHERE id = ? AND status = ?`,
      [orderId, order.status]
    );
    await conn.query(`UPDATE item SET status = 'sold', sold_at = NOW(), reserved_until = NULL WHERE id = ?`, [
      order.item_id
    ]);
    // 双方各 +2，满 10 单再 +5（写 credit_log，幂等）
    await settleOrderCompleted(conn, order);
  });

  return { orderId, status: 'completed', amount: Number(order.amount) };
}
