import { query, queryOne, withTransaction } from '../../db/pool.js';
import { AppError, CODES } from '../../utils/errors.js';
import { applyCredit, creditLevel } from '../../utils/credit.js';

const REVIEW_WINDOW_DAYS = 7;
const BAYES_C = 3;
const BAYES_M = 4.2;

const trim = (value) => (typeof value === 'string' ? value.trim() : value);
const toArray = (value) => {
  if (Array.isArray(value)) return value;
  if (value === undefined || value === null || value === '') return [];
  return [value];
};

function toReview(row) {
  return {
    id: row.id,
    rating: row.rating,
    content: row.content || '',
    createdAt: row.created_at,
    reviewer: {
      nickname: row.reviewer_nickname,
      studentNo: maskStudentNo(row.reviewer_student_no)
    },
    tags: row.tags ? String(row.tags).split('、').filter(Boolean) : []
  };
}

function maskStudentNo(studentNo) {
  if (!studentNo || studentNo.length < 8) return studentNo || '';
  return `${studentNo.slice(0, 4)}****${studentNo.slice(-2)}`;
}

/** 重算卖家口碑分（贝叶斯平滑，文档 5.4） */
export async function recalcRating(conn, sellerId) {
  const [[stats]] = await conn.query(
    `SELECT COUNT(*) AS total, COALESCE(SUM(rating), 0) AS sum_rating
       FROM review WHERE to_user_id = ? AND hidden = 0`,
    [sellerId]
  );
  const total = Number(stats.total);
  const sum = Number(stats.sum_rating);
  const bayes = total === 0 ? BAYES_M : (BAYES_C * BAYES_M + sum) / (BAYES_C + total);

  await conn.query('UPDATE user SET rating_count = ?, rating_bayes = ? WHERE id = ?', [
    total,
    Number(bayes.toFixed(2)),
    sellerId
  ]);
  return { count: total, bayes: Number(bayes.toFixed(2)) };
}

/** 提交评价：仅买家、已完成订单、7 天内、一单一评（文档 4.5.1） */
export async function createReview(buyerId, orderId, body = {}) {
  const order = await queryOne('SELECT * FROM trade_order WHERE id = ?', [orderId]);
  if (!order) throw new AppError(404, CODES.ORDER_NOT_FOUND, '订单不存在');
  if (order.buyer_id !== buyerId) {
    throw new AppError(403, CODES.ORDER_FORBIDDEN, '只有买家可以评价卖家');
  }
  if (order.status !== 'completed') {
    throw new AppError(409, CODES.ORDER_STATUS_CONFLICT, '订单完成后才能评价', { status: order.status });
  }

  if (order.completed_at) {
    const elapsed = Date.now() - new Date(order.completed_at).getTime();
    if (elapsed > REVIEW_WINDOW_DAYS * 86400000) {
      throw new AppError(409, CODES.ORDER_STATUS_CONFLICT, '评价窗口已关闭（完成后 7 天内可评价）');
    }
  }

  const exists = await queryOne('SELECT id FROM review WHERE order_id = ?', [orderId]);
  if (exists) throw new AppError(409, CODES.ORDER_STATUS_CONFLICT, '该订单已评价过');

  const rating = Number(body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new AppError(400, CODES.INVALID_PARAMS, '评分需为 1–5 星', { field: 'rating' });
  }

  const content = trim(body.content) || '';
  if (content.length > 200) {
    throw new AppError(400, CODES.INVALID_PARAMS, '评价内容不超过 200 字', { field: 'content' });
  }

  const tagIds = toArray(body.tagIds)
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0);
  if (tagIds.length > 3) {
    throw new AppError(400, CODES.INVALID_PARAMS, '最多选择 3 个标签', { field: 'tagIds' });
  }

  if (tagIds.length) {
    const rows = await query(
      `SELECT id FROM tag WHERE id IN (${tagIds.map(() => '?').join(',')}) AND scope = 'review' AND status = 'active'`,
      tagIds
    );
    if (rows.length !== tagIds.length) {
      throw new AppError(400, CODES.INVALID_PARAMS, '包含不可用的评价标签', { field: 'tagIds' });
    }
  }

  const result = await withTransaction(async (conn) => {
    const [insert] = await conn.query(
      `INSERT INTO review (order_id, from_user_id, to_user_id, rating, content)
       VALUES (?, ?, ?, ?, ?)`,
      [orderId, buyerId, order.seller_id, rating, content || null]
    );

    if (tagIds.length) {
      const values = tagIds.map(() => '(?, ?)').join(',');
      const params = tagIds.flatMap((tagId) => [insert.insertId, tagId]);
      await conn.query(`INSERT INTO review_tag (review_id, tag_id) VALUES ${values}`, params);
    }

    const stats = await recalcRating(conn, order.seller_id);
    return { reviewId: insert.insertId, ...stats };
  });

  return result;
}

/** 卖家的公开评价列表（只返回未隐藏的） */
export async function listUserReviews(userId, { page = 1, pageSize = 10 } = {}) {
  const rows = await query(
    `SELECT r.id, r.rating, r.content, r.created_at,
            u.nickname AS reviewer_nickname, u.student_no AS reviewer_student_no,
            GROUP_CONCAT(t.name SEPARATOR '、') AS tags
       FROM review r
       JOIN user u ON u.id = r.from_user_id
       LEFT JOIN review_tag rt ON rt.review_id = r.id
       LEFT JOIN tag t ON t.id = rt.tag_id
      WHERE r.to_user_id = ? AND r.hidden = 0
      GROUP BY r.id
      ORDER BY r.created_at DESC
      LIMIT ? OFFSET ?`,
    [userId, pageSize, (page - 1) * pageSize]
  );

  const [{ total }] = await query('SELECT COUNT(*) AS total FROM review WHERE to_user_id = ? AND hidden = 0', [
    userId
  ]);

  return { list: rows.map(toReview), total: Number(total), page, pageSize };
}

/** 我的信用分与流水（文档 5.3 可解释性） */
export async function getMyCredit(userId, { page = 1, pageSize = 20 } = {}) {
  const user = await queryOne('SELECT credit_score, rating_bayes, rating_count, completed_orders FROM user WHERE id = ?', [
    userId
  ]);
  if (!user) throw new AppError(404, CODES.NOT_FOUND, '用户不存在');

  const rows = await query(
    `SELECT id, delta, reason, ref_type, ref_id, balance, remark, created_at
       FROM credit_log WHERE user_id = ?
      ORDER BY created_at DESC, id DESC
      LIMIT ? OFFSET ?`,
    [userId, pageSize, (page - 1) * pageSize]
  );
  const [{ total }] = await query('SELECT COUNT(*) AS total FROM credit_log WHERE user_id = ?', [userId]);

  return {
    score: user.credit_score,
    level: creditLevel(user.credit_score),
    rating: Number(user.rating_bayes),
    ratingCount: user.rating_count,
    completedOrders: user.completed_orders,
    list: rows.map((row) => ({
      id: row.id,
      delta: row.delta,
      reason: row.reason,
      refType: row.ref_type,
      refId: row.ref_id,
      balance: row.balance,
      remark: row.remark,
      createdAt: row.created_at
    })),
    total: Number(total),
    page,
    pageSize
  };
}

/** 订单完成后的信用结算：双方 +2，满 10 单额外 +5（文档 5.3） */
export async function settleOrderCompleted(conn, order) {
  const results = [];

  for (const userId of [order.buyer_id, order.seller_id]) {
    await conn.query('UPDATE user SET completed_orders = completed_orders + 1 WHERE id = ?', [userId]);
    results.push(
      await applyCredit(conn, {
        userId,
        delta: 2,
        reason: 'trade_completed',
        refType: 'order',
        refId: order.id
      })
    );

    const [[user]] = await conn.query('SELECT completed_orders FROM user WHERE id = ?', [userId]);
    if (Number(user.completed_orders) >= 10) {
      results.push(
        await applyCredit(conn, {
          userId,
          delta: 5,
          reason: 'milestone_10',
          refType: 'system',
          refId: userId,
          remark: '累计完成 10 单'
        })
      );
    }
  }

  return results;
}
