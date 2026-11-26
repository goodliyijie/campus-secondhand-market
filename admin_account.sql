-- ============================================================
-- 「楼里清」初始管理员账号 v1.0（数据库已初始化后执行）
-- 依赖：schema.sql、seed.sql
-- 登录学号：20261201041    初始密码：admin@12345
-- 首次登录强制改密（must_change_password = 1）
-- 密码只存 bcrypt(cost=10) 哈希，绝不存明文
-- 兼容 MySQL 5.7 与 8.0（不使用 8.0.19+ 的 INSERT ... AS 行别名语法）
-- ============================================================

USE `loulqing`;

-- 先确保名单表里有该生（注册闸门 student_roster）
INSERT IGNORE INTO `student_roster`
  (`student_no`, `real_name`, `college`, `class_name`, `enrollment_year`, `batch_no`)
VALUES
  ('20261201041', '系统管理员', '信息学院', '管理一班', 2026, 'init-admin');

-- 写入/校正管理员账号（role=admin，status=active）
INSERT INTO `user`
  (`student_no`, `password_hash`, `must_change_password`, `real_name`,
   `college`, `class_name`, `enrollment_year`, `building`, `nickname`,
   `role`, `status`, `credit_score`, `rating_bayes`, `rating_count`, `completed_orders`)
VALUES
  ('20261201041',
   '$2a$10$g9wPX9FxJoEs1gI5Y3Ly5umBgutJTmuTB5QfYZwFP7FoFbhj1a8qm',
   1,
   '系统管理员',
   '信息学院', '管理一班', 2026, NULL, '管理员',
   'admin', 'active', 100, 4.20, 0, 0)
ON DUPLICATE KEY UPDATE
  `password_hash`        = VALUES(`password_hash`),
  `real_name`            = VALUES(`real_name`),
  `role`                 = VALUES(`role`),
  `status`               = VALUES(`status`),
  `must_change_password` = VALUES(`must_change_password`);

-- 校验：执行后应能查到 1 条，role=admin、status=active
-- SELECT id, student_no, real_name, role, status, must_change_password FROM `user`;
