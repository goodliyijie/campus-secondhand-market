import { query, queryOne, withTransaction } from '../../db/pool.js';
import { AppError, CODES } from '../../utils/errors.js';
import { applyCredit } from '../../utils/credit.js';

const TARGET_TYPES = ['item', 'user', 'review'];
const REASON_TYPES = ['fake', 'prohibited', 'fraud', 'harassment', 'privacy', 'irrelevant', 'other'];
const DAY_MS = 86400000;

export const REASON_LABELS = {
  fake: '虚假描述',
  prohibited: '违禁物品',
  fraud: '欺诈行为',
  harassment: '骚扰辱骂',
  privacy: '泄露隐私',
  irrelevant: '信息无关',
  other: '其他'
};

const trim = (value) => (typeof value === 'string' ? value.trim() : '');

/** 举报目标是否存在，并取出售家/作者用于回避与扣分 */
async function loadTarget(conn, targetType, targetId) {
  if (targetType === 'item') {
    const [[row]] = await conn.query('SELECT id, seller_id AS owner_id, title AS title, status FROM item WHERE id = ?', [
      targetId
    ]);
    return row || null;
  }
  if (targetType === 'user') {
    const [[row]] = await conn.query('SELECT id, id AS owner_id, nickname AS title, status FROM user WHERE id = ?', [
      targetId
    ]);
    return row || null;
  }
  const [[row]] = await conn.query(
    `SELECT r.id, r.to_user_id AS owner_id, CONCAT('对订单的评价 #', r.order_id) AS title, 'active' AS status
       FROM review r WHERE r.id = ?`,
    [targetId]
  );
  return row || null;
}

/** 提交举报（文档 4.8） */
export async function createReport(reporter, body = {}) {
  const targetType = trim(body.targetType);
  const targetId = Number(body.targetId);
  const reasonType = trim(body.reasonType);
  const description = trim(body.description);
  const evidence = trim(body.evidence);

  if (!TARGET_TYPES.includes(targetType)) {
    throw new AppError(400, CODES.INVALID_PARAMS, '举报对象类型不合法', { field: 'targetType' });
  }
  if (!Number.isInteger(targetId) || targetId <= 0) {
    throw new AppError(400, CODES.INVALID_PARAMS, '举报对象不存在', { field: 'targetId' });
  }
  if (!REASON_TYPES.includes(reasonType)) {
    throw new AppError(400, CODES.INVALID_PARAMS, '请选择举报原因', { field: 'reasonType' });
  }
  if (description.length > 300) {
    throw new AppError(400, CODES.INVALID_PARAMS, '补充说明不超过 300 字', { field: 'description' });
  }

  return withTransaction(async (conn) => {
    const target = await loadTarget(conn, targetType, targetId);
    if (!target) throw new AppError(404, CODES.NOT_FOUND, '举报对象不存在');
    if (targetType === 'item' && target.owner_id === reporter.id) {
      throw new AppError(422, CODES.FORBIDDEN, '不能举报自己发布的商品');
    }
    if (targetType === 'user' && target.owner_id === reporter.id) {
      throw new AppError(422, CODES.FORBIDDEN, '不能举报自己');
    }

    // 24 小时内对同一目标只能举报一次
    const [[dup]] = await conn.query(
      `SELECT id FROM report
        WHERE reporter_id = ? AND target_type = ? AND target_id = ?
          AND created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR)
        LIMIT 1`,
      [reporter.id, targetType, targetId]
    );
    if (dup) {
      throw new AppError(409, CODES.ORDER_STATUS_CONFLICT, '你已举报过该对象，请等待处理');
    }

    const [result] = await conn.query(
      `INSERT INTO report (target_type, target_id, reporter_id, reason_type, description, evidence)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [targetType, targetId, reporter.id, reasonType, description || null, evidence || null]
    );

    return { reportId: result.insertId, status: 'pending' };
  });
}

/** 我的举报记录 */
export async function listMyReports(userId, { page = 1, pageSize = 10 } = {}) {
  const rows = await query(
    `SELECT id, target_type, target_id, reason_type, description, status, handle_remark, handled_at, created_at
       FROM report WHERE reporter_id = ?
      ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [userId, pageSize, (page - 1) * pageSize]
  );
  const [row] = await query('SELECT COUNT(*) AS total FROM report WHERE reporter_id = ?', [userId]);

  return {
    list: rows.map((item) => ({
      id: item.id,
      targetType: item.target_type,
      targetId: item.target_id,
      reasonType: item.reason_type,
      reasonLabel: REASON_LABELS[item.reason_type] || item.reason_type,
      description: item.description,
      status: item.status,
      handleRemark: item.handle_remark,
      handledAt: item.handled_at,
      createdAt: item.created_at
    })),
    total: Number(row.total),
    page,
    pageSize
  };
}

/** 审核队列：自动排除与自己相关的举报（审核员回避） */
export async function listForAudit(auditorId, { status = 'pending', page = 1, pageSize = 20 } = {}) {
  const where = ['r.status = ?', 'r.reporter_id <> ?'];
  const args = [status, auditorId];

  const rows = await query(
    `SELECT r.*,
            u.nickname AS reporter_nickname, u.student_no AS reporter_student_no,
            i.title AS item_title, i.seller_id AS item_seller_id,
            su.nickname AS item_seller_nickname,
            tu.nickname AS target_user_nickname, tu.student_no AS target_user_student_no
       FROM report r
       JOIN user u ON u.id = r.reporter_id
       LEFT JOIN item i ON r.target_type = 'item' AND i.id = r.target_id
       LEFT JOIN user su ON su.id = i.seller_id
       LEFT JOIN user tu ON r.target_type = 'user' AND tu.id = r.target_id
      WHERE ${where.join(' AND ')}
      ORDER BY r.created_at ASC
      LIMIT ? OFFSET ?`,
    [...args, pageSize, (page - 1) * pageSize]
  );

  // 排除被举报对象恰好是自己的
  const filtered = rows.filter((row) => {
    if (row.target_type === 'item') return row.item_seller_id !== auditorId;
    if (row.target_type === 'user') return row.target_id !== auditorId;
    return true;
  });

  const [row] = await query(`SELECT COUNT(*) AS total FROM report r WHERE ${where.join(' AND ')}`, args);

  return {
    list: filtered.map((row) => ({
      id: row.id,
      targetType: row.target_type,
      targetId: row.target_id,
      reasonType: row.reason_type,
      reasonLabel: REASON_LABELS[row.reason_type] || row.reason_type,
      description: row.description,
      evidence: row.evidence,
      status: row.status,
      createdAt: row.created_at,
      reporter: { nickname: row.reporter_nickname, studentNo: maskNo(row.reporter_student_no) },
      target:
        row.target_type === 'item'
          ? { title: row.item_title, ownerNickname: row.item_seller_nickname }
          : row.target_type === 'user'
            ? { title: row.target_user_nickname, ownerNickname: row.target_user_nickname }
            : { title: `评价 #${row.target_id}`, ownerNickname: '—' }
    })),
    total: Number(row.total),
    page,
    pageSize
  };
}

function maskNo(value) {
  if (!value || value.length < 8) return value || '';
  return `${value.slice(0, 4)}****${value.slice(-2)}`;
}

/**
 * 处置举报（文档 4.8）
 * accept：商品下架 / 用户扣分 / 评价隐藏，并给责任方记 -10
 */
export async function handleReport(auditorId, reportId, { action, remark }) {
  if (!['accept', 'reject'].includes(action)) {
    throw new AppError(400, CODES.INVALID_PARAMS, 'action 只能是 accept 或 reject');
  }
  const note = trim(remark);
  if (action === 'reject' && !note) {
    throw new AppError(422, CODES.INVALID_PARAMS, '驳回必须填写说明', { field: 'remark' });
  }
  if (note.length > 200) {
    throw new AppError(422, CODES.INVALID_PARAMS, '处置说明不超过 200 字', { field: 'remark' });
  }

  const report = await queryOne('SELECT * FROM report WHERE id = ?', [reportId]);
  if (!report) throw new AppError(404, CODES.NOT_FOUND, '举报不存在');
  if (report.status !== 'pending') {
    throw new AppError(409, CODES.ORDER_STATUS_CONFLICT, '该举报已被处理', { status: report.status });
  }
  if (report.reporter_id === auditorId) {
    throw new AppError(403, CODES.FORBIDDEN, '不能处理自己提交的举报');
  }

  return withTransaction(async (conn) => {
    const target = await loadTarget(conn, report.target_type, report.target_id);
    if (!target) throw new AppError(404, CODES.NOT_FOUND, '举报对象已不存在');

    if (report.target_type === 'item' && target.owner_id === auditorId) {
      throw new AppError(403, CODES.FORBIDDEN, '不能处理与自己相关的举报');
    }
    if (report.target_type === 'user' && target.owner_id === auditorId) {
      throw new AppError(403, CODES.FORBIDDEN, '不能处理与自己相关的举报');
    }

    // 抢占式更新，避免两个审核员同时处理
    const [updated] = await conn.query(
      `UPDATE report
          SET status = ?, handled_by = ?, handle_remark = ?, handled_at = NOW()
        WHERE id = ? AND status = 'pending'`,
      [action === 'accept' ? 'accepted' : 'rejected', auditorId, note || null, reportId]
    );
    if (updated.affectedRows === 0) {
      throw new AppError(409, CODES.ORDER_STATUS_CONFLICT, '该举报已被其他审核员处理');
    }

    if (action === 'accept') {
      if (report.target_type === 'item') {
        await conn.query(`UPDATE item SET status = 'offline', offline_reason = 'reported' WHERE id = ?`, [
          report.target_id
        ]);
      } else if (report.target_type === 'review') {
        await conn.query('UPDATE review SET hidden = 1 WHERE id = ?', [report.target_id]);
      }

      // 责任方 -10（自举报自己的情况已在上方拦截）
      await applyCredit(conn, {
        userId: target.owner_id,
        delta: -10,
        reason: 'report_upheld',
        refType: 'report',
        refId: reportId,
        remark: `举报成立：${REASON_LABELS[report.reason_type] || report.reason_type}`
      });
    }

    return {
      reportId,
      status: action === 'accept' ? 'accepted' : 'rejected',
      targetType: report.target_type,
      targetId: report.target_id
    };
  });
}
