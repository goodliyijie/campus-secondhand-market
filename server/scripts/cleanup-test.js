/**
 * 清理测试残留数据（保留【演示】数据）
 * 用法：node scripts/cleanup-test.js
 * 按标题模式识别测试商品，连带删除其订单/评价/举报/信用流水，并重算用户信用与口碑
 */
import 'dotenv/config';
import mysql from 'mysql2/promise';

const conn = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME,
  allowPublicKeyRetrieval: true
});

const PATTERNS = [
  '测试台灯%',
  '订单测试商品%',
  'F4 %商品%',
  'F5 %商品%',
  'F6 %商品%',
  'F7 %商品%',
  'F8 %商品%',
  'F%评价商品%',
  'F%取消商品%',
  'F%爽约商品%',
  'F%超时商品%',
  'F%锁定商品%',
  'F%自提商品%',
  'F%面交商品%',
  'F%举报测试商品%'
];

const likeClause = PATTERNS.map(() => 'title LIKE ?').join(' OR ');
const [testItems] = await conn.query(`SELECT id, title, status FROM item WHERE (${likeClause})`, PATTERNS);
console.log(`识别到测试商品 ${testItems.length} 条`);

if (!testItems.length) {
  console.log('没有需要清理的数据');
  await conn.end();
  process.exit(0);
}

const ids = testItems.map((row) => row.id);
const ph = ids.map(() => '?').join(',');

// 1. 相关订单
const [orders] = await conn.query(`SELECT id FROM trade_order WHERE item_id IN (${ph})`, ids);
const orderIds = orders.map((row) => row.id);
const orderPh = orderIds.length ? orderIds.map(() => '?').join(',') : null;

// 2. 按外键顺序删除
let reportCount = 0;
if (orderPh) {
  const [review] = await conn.query(`DELETE FROM review WHERE order_id IN (${orderPh})`, orderIds);
  reportCount += review.affectedRows;
  const [credit] = await conn.query(
    `DELETE FROM credit_log WHERE ref_type = 'order' AND ref_id IN (${orderPh})`,
    orderIds
  );
  reportCount += credit.affectedRows;
  const [ordersDeleted] = await conn.query(`DELETE FROM trade_order WHERE id IN (${orderPh})`, orderIds);
  reportCount += ordersDeleted.affectedRows;
}

const [reports] = await conn.query(`DELETE FROM report WHERE target_type = 'item' AND target_id IN (${ph})`, ids);
reportCount += reports.affectedRows;

const [tags] = await conn.query(`DELETE FROM item_tag WHERE item_id IN (${ph})`, ids);
reportCount += tags.affectedRows;

const [itemsDeleted] = await conn.query(`DELETE FROM item WHERE id IN (${ph})`, ids);
reportCount += itemsDeleted.affectedRows;

// 3. 重算受影响用户的信用与口碑
const users = ['20261201001', '20261201002', '20261201003'];
for (const studentNo of users) {
  const [[user]] = await conn.query('SELECT id FROM user WHERE student_no = ?', [studentNo]);
  if (!user) continue;
  const [[rating]] = await conn.query(
    `SELECT COUNT(*) AS total, COALESCE(SUM(rating), 0) AS sum_rating
       FROM review WHERE to_user_id = ? AND hidden = 0`,
    [user.id]
  );
  const total = Number(rating.total);
  const bayes = total === 0 ? 4.2 : (3 * 4.2 + Number(rating.sum_rating)) / (3 + total);
  const [[ordersDone]] = await conn.query(
    `SELECT COUNT(*) AS total FROM trade_order WHERE status = 'completed' AND (buyer_id = ? OR seller_id = ?)`,
    [user.id, user.id]
  );
  await conn.query(
    `UPDATE user SET credit_score = 100, rating_count = ?, rating_bayes = ?, completed_orders = ? WHERE id = ?`,
    [total, Number(bayes.toFixed(2)), Number(ordersDone.total), user.id]
  );
  console.log(`重算 ${studentNo}：评价 ${total} 条、完成 ${ordersDone.total} 单、信用重置 100`);
}

// 4. 清理孤儿信用流水（指向已删订单）
await conn.query(
  `DELETE FROM credit_log WHERE ref_type = 'order' AND ref_id NOT IN (SELECT id FROM trade_order)`
);

const [[remaining]] = await conn.query(`SELECT COUNT(*) AS total FROM item`);
const [[onSale]] = await conn.query(`SELECT COUNT(*) AS total FROM item WHERE status = 'on_sale'`);
console.log(`\n清理完成，共删除 ${reportCount} 行`);
console.log(`剩余商品 ${remaining.total} 件（在售 ${onSale.total} 件）`);

await conn.end();
