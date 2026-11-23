-- ============================================================
-- 「楼里清」初始管理员账号 v1.0
-- 依赖：先执行 schema.sql、seed.sql
-- 说明：密码用 bcrypt 加密存储（cost=10），绝不存明文
-- 登录学号：20261201041    初始密码：admin（建议首次登录后立即修改）
-- ============================================================

USE `loulqing`;

-- 先确保名单表里有该生（注册闸门 student_roster），避免后台/注册校验查不到
INSERT IGNORE INTO `student_roster`
  (`student_no`, `real_name`, `college`, `class_name`, `enrollment_year`, `batch_no`)
VALUES
  ('20261201041', '系统管理员', '信息学院', '管理一班', 2026, 'init-admin');

-- 写入管理员账号（role=admin，status=active）
-- password_hash 为明文 admin 的 bcrypt(cost=10) 结果，已用 bcrypt.compare 校验通过
INSERT INTO `user`
  (`student_no`, `password_hash`, `must_change_password`, `real_name`,
   `college`, `class_name`, `enrollment_year`, `building`, `nickname`,
   `role`, `status`, `credit_score`, `rating_bayes`, `rating_count`, `completed_orders`)
VALUES
  ('20261201041',
   '$2b$10$IzE8EDrczYNXZbMEIoVqt.373i9yJDSNpx0hDCn/vQJ3KvfflcL7y',
   0,
   '系统管理员',
   '信息学院', '管理一班', 2026, NULL, '管理员',
   'admin', 'active', 100, 4.20, 0, 0) AS new_row
ON DUPLICATE KEY UPDATE
  `password_hash` = new_row.`password_hash`,
  `role`          = new_row.`role`,
  `status`        = new_row.`status`;

-- 校验：执行后应能查到 1 条，role=admin、status=active
-- SELECT id, student_no, real_name, role, status, must_change_password FROM `user`;
