/**
 * 信用分结算（文档 5.3）
 * 所有加减分都必须走 applyCredit：改分数 + 写 credit_log 在同一事务，
 * 唯一键 (ref_type, ref_id, reason) 保证幂等，实际变动为 0 时不记流水。
 */

export const CREDIT_REASONS = {
  trade_completed: '完成交易',
  milestone_10: '完成 10 单奖励',
  pickup_no_show: '自提爽约',
  seller_cancel: '卖家取消',
  buyer_cancel: '买家取消',
  report_upheld: '举报成立',
  appeal_revert: '申诉撤销'
};

const MIN = 0;
const MAX = 120;

/**
 * @param {import('mysql2/promise').PoolConnection} conn 事务连接
 * @param {object} params
 * @param {number} params.userId 用户
 * @param {number} params.delta 变动值（+2 / -5 ...）
 * @param {keyof CREDIT_REASONS} params.reason
 * @param {'order'|'report'|'system'} params.refType
 * @param {number|null} params.refId
 * @param {string} [params.remark]
 */
export async function applyCredit(conn, { userId, delta, reason, refType, refId = null, remark = null }) {
  const [[row]] = await conn.query('SELECT credit_score FROM user WHERE id = ? FOR UPDATE', [userId]);
  if (!row) return { skipped: true, balance: null };

  const next = Math.min(MAX, Math.max(MIN, row.credit_score + delta));
  const actual = next - row.credit_score;
  if (actual === 0) {
    return { skipped: true, balance: row.credit_score };
  }

  const [insert] = await conn.query(
    `INSERT IGNORE INTO credit_log (user_id, delta, reason, ref_type, ref_id, balance, remark)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [userId, actual, reason, refType, refId, next, remark]
  );
  // 唯一键冲突说明这笔已经结算过，不能再改分数
  if (insert.affectedRows === 0) {
    return { skipped: true, balance: row.credit_score };
  }

  await conn.query('UPDATE user SET credit_score = ? WHERE id = ?', [next, userId]);
  return { skipped: false, delta: actual, balance: next };
}

/** 信用分等级（文档 5.3 分级后果） */
export function creditLevel(score) {
  if (score >= 90) return { level: 'excellent', label: '优秀', restricted: false };
  if (score >= 70) return { level: 'normal', label: '正常', restricted: false };
  if (score >= 60) return { level: 'warning', label: '警示', restricted: false };
  if (score >= 40) return { level: 'limited', label: '受限', restricted: true };
  return { level: 'low', label: '极低', restricted: true };
}
