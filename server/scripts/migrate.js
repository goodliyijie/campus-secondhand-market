// [AI-GENERATED] item.deleted_at 与索引迁移由 AI 生成。
/**
 * 轻量迁移：为已有数据库补齐新增列/索引（幂等，可重复执行）
 * 用法：node scripts/migrate.js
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

const MIGRATIONS = [
  {
    name: 'trade_order.trade_code（交割码明文列，演示用）',
    check: `SHOW COLUMNS FROM trade_order LIKE 'trade_code'`,
    apply: `ALTER TABLE trade_order ADD COLUMN trade_code CHAR(6) NULL AFTER trade_code_hash`
  },
  {
    name: 'credit_log 唯一键补上 user_id（一笔订单双方都要加分）',
    check: `SHOW INDEX FROM credit_log WHERE Key_name = 'uk_user_ref_reason'`,
    apply: `ALTER TABLE credit_log DROP INDEX uk_ref_reason, ADD UNIQUE KEY uk_user_ref_reason (user_id, ref_type, ref_id, reason)`
  },
  {
    name: 'trade_order.trade_code_locked_until（交割码锁定 30 分钟）',
    check: `SHOW COLUMNS FROM trade_order LIKE 'trade_code_locked_until'`,
    apply: `ALTER TABLE trade_order ADD COLUMN trade_code_locked_until DATETIME NULL AFTER trade_code_attempts`
  },
  // [AI-GENERATED] 商品软删除字段与索引迁移
  {
    name: 'item.deleted_at（商品软删除）',
    check: `SHOW COLUMNS FROM item LIKE 'deleted_at'`,
    apply: `ALTER TABLE item ADD COLUMN deleted_at DATETIME NULL AFTER offline_reason`
  },
  {
    name: 'item.idx_seller_deleted（我的发布软删除过滤索引）',
    check: `SHOW INDEX FROM item WHERE Key_name = 'idx_seller_deleted'`,
    apply: `ALTER TABLE item ADD KEY idx_seller_deleted (seller_id, deleted_at)`
  }
];

for (const migration of MIGRATIONS) {
  const [rows] = await conn.query(migration.check);
  if (rows.length) {
    console.log(`skip  ${migration.name}（已存在）`);
    continue;
  }
  await conn.query(migration.apply);
  console.log(`apply ${migration.name}`);
}

const [cols] = await conn.query(`SHOW COLUMNS FROM trade_order LIKE 'trade_code%'`);
console.log('当前列：', cols.map((c) => c.Field).join(', '));

await conn.end();
