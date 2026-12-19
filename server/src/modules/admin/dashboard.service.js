// [AI-GENERATED] 看板统计中排除软删除商品的查询条件由 AI 生成。
import { query, queryOne } from '../../db/pool.js';

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** 指标卡（文档 5.6） */
export async function getSummary() {
  const [todayItems] = await query(
    `SELECT COUNT(*) AS total FROM item WHERE deleted_at IS NULL AND DATE(created_at) = CURDATE()`
  );
  const [pendingItems] = await query(
    `SELECT COUNT(*) AS total FROM item WHERE deleted_at IS NULL AND status = 'pending'`
  );
  const [activeOrders] = await query(
    `SELECT COUNT(*) AS total FROM trade_order WHERE status IN ('paid','confirmed','delivered')`
  );
  const [todayGmv] = await query(
    `SELECT COALESCE(SUM(amount), 0) AS total FROM trade_order
      WHERE status = 'completed' AND DATE(completed_at) = CURDATE()`
  );
  const [todayOrders] = await query(
    `SELECT COUNT(*) AS total FROM trade_order WHERE status = 'completed' AND DATE(completed_at) = CURDATE()`
  );
  const [pendingReports] = await query(
    `SELECT COUNT(*) AS total FROM report WHERE status = 'pending'`
  ).catch(() => [{ total: 0 }]);

  return {
    todayItems: Number(todayItems.total),
    pendingItems: Number(pendingItems.total),
    activeOrders: Number(activeOrders.total),
    todayGmv: Number(todayGmv.total),
    todayOrders: Number(todayOrders.total),
    pendingReports: Number(pendingReports.total)
  };
}

/** 近 N 天成交趋势（成交额 + 订单数），缺失日期补 0 */
export async function getTrend(days = 30) {
  const span = Math.min(90, Math.max(7, Number(days) || 30));
  const rows = await query(
    `SELECT DATE(completed_at) AS d, COUNT(*) AS orders, COALESCE(SUM(amount), 0) AS amount
       FROM trade_order
      WHERE status = 'completed'
        AND completed_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
      GROUP BY DATE(completed_at)`,
    [span - 1]
  );

  const map = new Map(
    rows.map((row) => [dayKey(new Date(row.d)), { orders: Number(row.orders), amount: Number(row.amount) }])
  );

  const list = [];
  for (let i = span - 1; i >= 0; i -= 1) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    const key = dayKey(date);
    const hit = map.get(key) || { orders: 0, amount: 0 };
    list.push({ date: key, orders: hit.orders, amount: hit.amount });
  }

  return { days: span, list };
}

/** 交割方式与时长分布 */
export async function getDeliveryStats() {
  const modes = await query(
    `SELECT delivery_mode AS mode, COUNT(*) AS total, COALESCE(SUM(amount), 0) AS amount
       FROM trade_order WHERE status = 'completed'
      GROUP BY delivery_mode`
  );
  const [duration] = await query(
    `SELECT AVG(TIMESTAMPDIFF(HOUR, paid_at, delivered_at)) AS pickup_hours,
            AVG(TIMESTAMPDIFF(HOUR, paid_at, completed_at)) AS total_hours
       FROM trade_order
      WHERE status = 'completed'`
  );
  const [refund] = await query(
    `SELECT
        SUM(CASE WHEN status = 'refunded' THEN 1 ELSE 0 END) AS refunded,
        COUNT(*) AS total
       FROM trade_order`
  );

  const total = modes.reduce((sum, row) => sum + Number(row.total), 0);
  return {
    modes: modes.map((row) => ({
      mode: row.mode,
      total: Number(row.total),
      amount: Number(row.amount),
      ratio: total ? Number((Number(row.total) / total).toFixed(3)) : 0
    })),
    avgPickupHours: duration?.pickup_hours ? Number(Number(duration.pickup_hours).toFixed(1)) : null,
    avgTotalHours: duration?.total_hours ? Number(Number(duration.total_hours).toFixed(1)) : null,
    refundRatio: Number(refund.total) ? Number((Number(refund.refunded) / Number(refund.total)).toFixed(3)) : 0
  };
}

/** 货架治理：状态分布、寄存商品、僵尸商品 */
export async function getShelfStats() {
  const byStatus = await query(
    `SELECT status, COUNT(*) AS total FROM item WHERE deleted_at IS NULL GROUP BY status`
  );
  const [stored] = await query(
    `SELECT COUNT(*) AS total FROM item
      WHERE deleted_at IS NULL AND status = 'on_sale' AND storage_location_id IS NOT NULL`
  );
  const [zombie] = await query(
    `SELECT COUNT(*) AS total
       FROM item i JOIN user u ON u.id = i.seller_id
      WHERE i.deleted_at IS NULL AND i.status = 'on_sale'
        AND (u.last_active_at IS NULL OR u.last_active_at < DATE_SUB(NOW(), INTERVAL 14 DAY))`
  );
  const [reserved] = await query(
    `SELECT COUNT(*) AS total FROM item WHERE deleted_at IS NULL AND status = 'reserved'`
  );

  const total = byStatus.reduce((sum, row) => sum + Number(row.total), 0);
  return {
    total,
    byStatus: byStatus.map((row) => ({ status: row.status, total: Number(row.total) })),
    stored: Number(stored.total),
    zombie: Number(zombie.total),
    reserved: Number(reserved.total)
  };
}

export async function getDashboard(days = 30) {
  const [summary, trend, delivery, shelf] = await Promise.all([
    getSummary(),
    getTrend(days),
    getDeliveryStats(),
    getShelfStats()
  ]);
  return { summary, trend, delivery, shelf };
}
