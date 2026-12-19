-- [AI-GENERATED] deleted_at 字段与索引由 AI 生成。

-- 「楼里清」MySQL 表结构 v1.0
-- 第 12 周冻结 · 16 张表 · MySQL 8.0 / 5.7 兼容
-- 约定：utf8mb4 + InnoDB；商品/用户/评价永不物理删除；外键 RESTRICT
-- 执行：mysql -u root -p < schema.sql
-- ============================================================

-- 自动创建并选中数据库（DataGrip 中可直接整文件执行，无需手动建库）
CREATE DATABASE IF NOT EXISTS `loulqing`
  DEFAULT CHARSET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `loulqing`;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `audit_log`;
DROP TABLE IF EXISTS `credit_log`;
DROP TABLE IF EXISTS `message`;
DROP TABLE IF EXISTS `report`;
DROP TABLE IF EXISTS `review_tag`;
DROP TABLE IF EXISTS `review`;
DROP TABLE IF EXISTS `trade_order`;
DROP TABLE IF EXISTS `favorite`;
DROP TABLE IF EXISTS `item_tag`;
DROP TABLE IF EXISTS `item`;
DROP TABLE IF EXISTS `location`;
DROP TABLE IF EXISTS `tag`;
DROP TABLE IF EXISTS `category`;
DROP TABLE IF EXISTS `user_session`;
DROP TABLE IF EXISTS `student_roster`;
DROP TABLE IF EXISTS `user`;

SET FOREIGN_KEY_CHECKS = 1;

-- ------------------------------------------------------------
-- 1. user 用户
-- ------------------------------------------------------------
CREATE TABLE `user` (
  `id`                   BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `student_no`           VARCHAR(20)     NOT NULL                COMMENT '学号，唯一，注册后不可修改',
  `password_hash`        VARCHAR(100)    NOT NULL                COMMENT 'bcrypt，cost=10',
  `must_change_password` TINYINT(1)      NOT NULL DEFAULT 0      COMMENT '管理员重置后为 1，登录强制改密',
  `real_name`            VARCHAR(30)     NOT NULL                COMMENT '真实姓名，与学籍一致',
  `college`              VARCHAR(50)     DEFAULT NULL,
  `class_name`           VARCHAR(50)     DEFAULT NULL,
  `enrollment_year`      SMALLINT        DEFAULT NULL            COMMENT '学号前四位推导',
  `building`             VARCHAR(30)     DEFAULT NULL            COMMENT '宿舍楼，影响排序与交割',
  `nickname`             VARCHAR(30)     NOT NULL,
  `avatar`               VARCHAR(255)    DEFAULT NULL,
  `role`                 ENUM('student','auditor','admin') NOT NULL DEFAULT 'student',
  `status`               ENUM('active','disabled')        NOT NULL DEFAULT 'active',
  `credit_score`         SMALLINT        NOT NULL DEFAULT 100  COMMENT '0~120，只读，由 credit_log 驱动',
  `rating_bayes`         DECIMAL(3,2)    NOT NULL DEFAULT 4.20 COMMENT '口碑分（贝叶斯平滑），冗余字段',
  `rating_count`         INT             NOT NULL DEFAULT 0,
  `completed_orders`     INT             NOT NULL DEFAULT 0,
  `failed_login_count`   TINYINT         NOT NULL DEFAULT 0,
  `locked_until`         DATETIME        DEFAULT NULL,
  `last_active_at`       DATETIME        DEFAULT NULL            COMMENT '活跃度，僵尸商品治理用',
  `last_login_at`        DATETIME        DEFAULT NULL,
  `created_at`           DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`           DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_student_no` (`student_no`),
  KEY `idx_role_status` (`role`,`status`),
  KEY `idx_building` (`building`),
  KEY `idx_last_active` (`last_active_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户';

-- ------------------------------------------------------------
-- 2. student_roster 班级名单（注册闸门）
-- ------------------------------------------------------------
CREATE TABLE `student_roster` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `student_no`      VARCHAR(20)     NOT NULL,
  `real_name`       VARCHAR(30)     NOT NULL,
  `college`         VARCHAR(50)     DEFAULT NULL,
  `class_name`      VARCHAR(50)     DEFAULT NULL,
  `enrollment_year` SMALLINT        DEFAULT NULL,
  `batch_no`        VARCHAR(32)     DEFAULT NULL            COMMENT '导入批次，便于整批撤销',
  `imported_by`     BIGINT UNSIGNED DEFAULT NULL,
  `created_at`      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_roster_student_no` (`student_no`),
  KEY `idx_class` (`class_name`),
  KEY `idx_batch` (`batch_no`),
  CONSTRAINT `fk_roster_importer` FOREIGN KEY (`imported_by`) REFERENCES `user` (`id`) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='班级名单';

-- ------------------------------------------------------------
-- 3. user_session 登录会话（refresh token）
-- ------------------------------------------------------------
CREATE TABLE `user_session` (
  `id`                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`            BIGINT UNSIGNED NOT NULL,
  `refresh_token_hash` CHAR(64)        NOT NULL              COMMENT '只存哈希，不存明文',
  `user_agent`         VARCHAR(255)    DEFAULT NULL,
  `ip`                 VARCHAR(45)     DEFAULT NULL,
  `expires_at`         DATETIME        NOT NULL,
  `revoked_at`         DATETIME        DEFAULT NULL          COMMENT '非空即失效',
  `created_at`         DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_refresh_hash` (`refresh_token_hash`),
  KEY `idx_user_revoked` (`user_id`,`revoked_at`),
  KEY `idx_expires` (`expires_at`),
  CONSTRAINT `fk_session_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`id`) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='登录会话';

-- ------------------------------------------------------------
-- 4. category 分类（两级）
-- ------------------------------------------------------------
CREATE TABLE `category` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `parent_id`  INT UNSIGNED DEFAULT NULL                    COMMENT 'NULL 为一级分类',
  `name`       VARCHAR(30)  NOT NULL,
  `sort`       SMALLINT     NOT NULL DEFAULT 0,
  `status`     ENUM('active','disabled') NOT NULL DEFAULT 'active',
  `is_system`  TINYINT(1)   NOT NULL DEFAULT 0              COMMENT '「其他」兜底类目：不可删不可停用',
  `created_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_parent_sort` (`parent_id`,`sort`),
  KEY `idx_status` (`status`),
  CONSTRAINT `fk_category_parent` FOREIGN KEY (`parent_id`) REFERENCES `category` (`id`) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='分类';

-- ------------------------------------------------------------
-- 5. tag 标签字典（商品 + 评价共表）
-- ------------------------------------------------------------
CREATE TABLE `tag` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name`       VARCHAR(20)  NOT NULL,
  `scope`      ENUM('item','review') NOT NULL,
  `status`     ENUM('active','disabled','deleted') NOT NULL DEFAULT 'active',
  `sort`       SMALLINT     NOT NULL DEFAULT 0,
  `deleted_at` DATETIME     DEFAULT NULL                    COMMENT '软删时间；永不物理删除',
  `created_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_scope_name` (`scope`,`name`),
  KEY `idx_scope_status` (`scope`,`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='标签字典';

-- ------------------------------------------------------------
-- 6. location 地点字典（自提点 + 面交地标）
-- ------------------------------------------------------------
CREATE TABLE `location` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name`       VARCHAR(50)  NOT NULL,
  `type`       ENUM('pickup','meet') NOT NULL,
  `building`   VARCHAR(30)  DEFAULT NULL,
  `detail`     VARCHAR(100) DEFAULT NULL,
  `open_hours` VARCHAR(50)  DEFAULT NULL                    COMMENT '如 08:00-22:00',
  `status`     ENUM('active','disabled') NOT NULL DEFAULT 'active',
  `sort`       SMALLINT     NOT NULL DEFAULT 0,
  `created_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_type_status` (`type`,`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='地点字典';

-- ------------------------------------------------------------
-- 7. item 商品
-- ------------------------------------------------------------
CREATE TABLE `item` (
  `id`                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `seller_id`           BIGINT UNSIGNED NOT NULL,
  `category_id`         INT UNSIGNED    NOT NULL             COMMENT '永不为空，删除分类前先迁移',
  `title`               VARCHAR(60)     NOT NULL,
  `description`         TEXT,
  `price`               DECIMAL(10,2)   NOT NULL,
  `original_price`      DECIMAL(10,2)   DEFAULT NULL,
  `condition_level`     ENUM('new','like_new','good','fair') NOT NULL DEFAULT 'good',
  `images`              JSON            NOT NULL             COMMENT '1~6 个 URL 的数组',
  `building`            VARCHAR(30)     NOT NULL,
  `delivery_mode`       SET('pickup','meet') NOT NULL        COMMENT '卖家声明的能力集',
  `meet_slots`          SET('weekday_pm','weekend_day','weekend_pm') DEFAULT NULL,
  `is_bulky`            TINYINT(1)      NOT NULL DEFAULT 0   COMMENT '大件：禁用自提点',
  `sale_type`           ENUM('normal','bundle','giveaway') NOT NULL DEFAULT 'normal',
  `status`              ENUM('pending','on_sale','reserved','sold','offline','rejected') NOT NULL DEFAULT 'pending',
  `reject_reason`       VARCHAR(200)    DEFAULT NULL,
  `offline_reason`      ENUM('seller_offline','seller_inactive','pickup_timeout','reported','manual') DEFAULT NULL,
  -- [AI-GENERATED] 商品软删除字段
  `deleted_at`          DATETIME        DEFAULT NULL         COMMENT '卖家软删除时间；非空即不再展示',
  `storage_location_id` INT UNSIGNED    DEFAULT NULL         COMMENT '寄存点位，非空表示货在点位',
  `stored_at`           DATETIME        DEFAULT NULL,
  `view_count`          INT             NOT NULL DEFAULT 0,
  `favorite_count`      INT             NOT NULL DEFAULT 0,
  `reserved_until`      DATETIME        DEFAULT NULL         COMMENT '锁单/支付窗口',
  `audited_by`          BIGINT UNSIGNED DEFAULT NULL,
  `audited_at`          DATETIME        DEFAULT NULL,
  `sold_at`             DATETIME        DEFAULT NULL,
  `created_at`          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_status_cat_ctime` (`status`,`category_id`,`created_at`),
  KEY `idx_seller_status` (`seller_id`,`status`),
  KEY `idx_building_status` (`building`,`status`),
  -- [AI-GENERATED] 我的发布软删除查询索引
  KEY `idx_seller_deleted` (`seller_id`,`deleted_at`),
  KEY `idx_storage` (`storage_location_id`),
  KEY `idx_title` (`title`(20)),
  CONSTRAINT `fk_item_seller`   FOREIGN KEY (`seller_id`)           REFERENCES `user` (`id`)     ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT `fk_item_category` FOREIGN KEY (`category_id`)         REFERENCES `category` (`id`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT `fk_item_storage`  FOREIGN KEY (`storage_location_id`) REFERENCES `location` (`id`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT `fk_item_auditor`  FOREIGN KEY (`audited_by`)          REFERENCES `user` (`id`)     ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商品';

-- ------------------------------------------------------------
-- 8. item_tag 商品-标签
-- ------------------------------------------------------------
CREATE TABLE `item_tag` (
  `item_id` BIGINT UNSIGNED NOT NULL,
  `tag_id`  INT UNSIGNED    NOT NULL,
  PRIMARY KEY (`item_id`,`tag_id`),
  KEY `idx_tag` (`tag_id`),
  CONSTRAINT `fk_it_item` FOREIGN KEY (`item_id`) REFERENCES `item` (`id`) ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT `fk_it_tag`  FOREIGN KEY (`tag_id`)  REFERENCES `tag` (`id`)  ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商品标签关联';

-- ------------------------------------------------------------
-- 9. favorite 收藏
-- ------------------------------------------------------------
CREATE TABLE `favorite` (
  `user_id`    BIGINT UNSIGNED NOT NULL,
  `item_id`    BIGINT UNSIGNED NOT NULL,
  `created_at` DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`,`item_id`),
  KEY `idx_item` (`item_id`),
  KEY `idx_user_time` (`user_id`,`created_at`),
  CONSTRAINT `fk_fav_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`id`) ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT `fk_fav_item` FOREIGN KEY (`item_id`) REFERENCES `item` (`id`) ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='收藏';

-- ------------------------------------------------------------
-- 10. trade_order 订单
-- ------------------------------------------------------------
CREATE TABLE `trade_order` (
  `id`                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_no`          VARCHAR(24)     NOT NULL,
  `item_id`           BIGINT UNSIGNED NOT NULL,
  `buyer_id`          BIGINT UNSIGNED NOT NULL,
  `seller_id`         BIGINT UNSIGNED NOT NULL,
  `delivery_mode`     ENUM('pickup','meet') NOT NULL,
  `location_id`       INT UNSIGNED    NOT NULL             COMMENT '自提点或面交地标',
  `meet_time_start`   DATETIME        DEFAULT NULL,
  `meet_time_end`     DATETIME        DEFAULT NULL,
  `amount`            DECIMAL(10,2)   NOT NULL,
  `status`            ENUM('unpaid','paid','confirmed','delivered','completed','refunded','cancelled') NOT NULL DEFAULT 'unpaid',
  `pay_deadline`      DATETIME        NOT NULL             COMMENT 'created_at + 15min',
  `trade_code_hash`   CHAR(64)        DEFAULT NULL         COMMENT '确认时生成，存哈希',
  `trade_code`        CHAR(6)         DEFAULT NULL         COMMENT '演示用明文码：买家需多次回显，生产环境应改为加密存储',
  `trade_code_attempts` TINYINT       NOT NULL DEFAULT 0   COMMENT '输错 5 次锁定',
  `trade_code_locked_until` DATETIME  DEFAULT NULL         COMMENT '交割码锁定截止时间（30 分钟）',
  `pay_channel`       ENUM('wechat','alipay') DEFAULT NULL,
  `pay_trade_no`      VARCHAR(40)     DEFAULT NULL,
  `paid_at`           DATETIME        DEFAULT NULL,
  `confirmed_at`      DATETIME        DEFAULT NULL,
  `delivered_at`      DATETIME        DEFAULT NULL,
  `delivered_photo`   VARCHAR(255)    DEFAULT NULL         COMMENT '投递凭证照片',
  `pickup_deadline`   DATETIME        DEFAULT NULL         COMMENT 'delivered_at + 48h',
  `completed_at`      DATETIME        DEFAULT NULL,
  `refunded_at`       DATETIME        DEFAULT NULL,
  `refund_reason`     ENUM('seller_reject','confirm_timeout','pay_timeout','pickup_timeout','meet_timeout','buyer_cancel','seller_cancel') DEFAULT NULL,
  `cancel_by`         BIGINT UNSIGNED DEFAULT NULL,
  `cancel_reason`     VARCHAR(100)    DEFAULT NULL,
  `remark`            VARCHAR(200)    DEFAULT NULL         COMMENT '买家预约备注',
  `buyer_student_no`  VARCHAR(20)     NOT NULL             COMMENT '身份快照',
  `buyer_name`        VARCHAR(30)     NOT NULL,
  `seller_student_no` VARCHAR(20)     NOT NULL,
  `seller_name`       VARCHAR(30)     NOT NULL,
  `created_at`        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_order_no` (`order_no`),
  KEY `idx_item_status` (`item_id`,`status`),
  KEY `idx_buyer_ctime` (`buyer_id`,`created_at`),
  KEY `idx_seller_ctime` (`seller_id`,`created_at`),
  KEY `idx_status_paydeadline` (`status`,`pay_deadline`),
  KEY `idx_status_pickupdeadline` (`status`,`pickup_deadline`),
  CONSTRAINT `fk_order_item`     FOREIGN KEY (`item_id`)     REFERENCES `item` (`id`)     ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT `fk_order_buyer`    FOREIGN KEY (`buyer_id`)    REFERENCES `user` (`id`)     ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT `fk_order_seller`   FOREIGN KEY (`seller_id`)   REFERENCES `user` (`id`)     ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT `fk_order_location` FOREIGN KEY (`location_id`) REFERENCES `location` (`id`) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='订单';

-- ------------------------------------------------------------
-- 11. review 评价（单向：买家评卖家）
-- ------------------------------------------------------------
CREATE TABLE `review` (
  `id`            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id`      BIGINT UNSIGNED NOT NULL,
  `from_user_id`  BIGINT UNSIGNED NOT NULL                 COMMENT '买家',
  `to_user_id`    BIGINT UNSIGNED NOT NULL                 COMMENT '卖家',
  `rating`        TINYINT         NOT NULL                 COMMENT '1~5',
  `content`       VARCHAR(200)    DEFAULT NULL,
  `hidden`        TINYINT(1)      NOT NULL DEFAULT 0       COMMENT '违规隐藏，不物理删',
  `hidden_reason` VARCHAR(100)    DEFAULT NULL,
  `hidden_at`     DATETIME        DEFAULT NULL,
  `created_at`    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_order` (`order_id`),
  KEY `idx_to_user_time` (`to_user_id`,`created_at`),
  KEY `idx_from_user` (`from_user_id`),
  CONSTRAINT `fk_review_order` FOREIGN KEY (`order_id`)     REFERENCES `trade_order` (`id`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT `fk_review_from`  FOREIGN KEY (`from_user_id`) REFERENCES `user` (`id`)        ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT `fk_review_to`    FOREIGN KEY (`to_user_id`)   REFERENCES `user` (`id`)        ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='评价';

-- ------------------------------------------------------------
-- 12. review_tag 评价-标签
-- ------------------------------------------------------------
CREATE TABLE `review_tag` (
  `review_id` BIGINT UNSIGNED NOT NULL,
  `tag_id`    INT UNSIGNED    NOT NULL,
  PRIMARY KEY (`review_id`,`tag_id`),
  KEY `idx_tag` (`tag_id`),
  CONSTRAINT `fk_rt_review` FOREIGN KEY (`review_id`) REFERENCES `review` (`id`) ON DELETE CASCADE  ON UPDATE RESTRICT,
  CONSTRAINT `fk_rt_tag`    FOREIGN KEY (`tag_id`)    REFERENCES `tag` (`id`)    ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='评价标签关联';

-- ------------------------------------------------------------
-- 13. report 举报 / 申诉
-- ------------------------------------------------------------
CREATE TABLE `report` (
  `id`           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `target_type`  ENUM('item','user','review') NOT NULL,
  `target_id`    BIGINT UNSIGNED NOT NULL,
  `reporter_id`  BIGINT UNSIGNED NOT NULL,
  `reason_type`  ENUM('fake','prohibited','fraud','harassment','privacy','irrelevant','other') NOT NULL,
  `description`  VARCHAR(300)    DEFAULT NULL,
  `evidence`     VARCHAR(255)    DEFAULT NULL             COMMENT '截图路径',
  `status`       ENUM('pending','accepted','rejected') NOT NULL DEFAULT 'pending',
  `parent_id`    BIGINT UNSIGNED DEFAULT NULL             COMMENT '申诉挂在原举报下',
  `handled_by`   BIGINT UNSIGNED DEFAULT NULL,
  `handle_remark` VARCHAR(200)   DEFAULT NULL,
  `handled_at`   DATETIME        DEFAULT NULL,
  `created_at`   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_status_ctime` (`status`,`created_at`),
  KEY `idx_target` (`target_type`,`target_id`),
  KEY `idx_parent` (`parent_id`),
  KEY `idx_reporter` (`reporter_id`),
  CONSTRAINT `fk_report_reporter` FOREIGN KEY (`reporter_id`) REFERENCES `user` (`id`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT `fk_report_handler`  FOREIGN KEY (`handled_by`)  REFERENCES `user` (`id`) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT `fk_report_parent`   FOREIGN KEY (`parent_id`)   REFERENCES `report` (`id`) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='举报与申诉';

-- ------------------------------------------------------------
-- 14. credit_log 信用流水
-- ------------------------------------------------------------
CREATE TABLE `credit_log` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`    BIGINT UNSIGNED NOT NULL,
  `delta`      SMALLINT        NOT NULL,
  `reason`     ENUM('trade_completed','milestone_10','pickup_no_show','seller_cancel','buyer_cancel','report_upheld','appeal_revert') NOT NULL,
  `ref_type`   ENUM('order','report','system') NOT NULL DEFAULT 'system',
  `ref_id`     BIGINT UNSIGNED DEFAULT NULL,
  `balance`    SMALLINT        DEFAULT NULL                COMMENT '变动后余额，便于查账',
  `remark`     VARCHAR(100)    DEFAULT NULL,
  `created_at` DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_ref_reason` (`user_id`,`ref_type`,`ref_id`,`reason`),
  KEY `idx_user_time` (`user_id`,`created_at`),
  CONSTRAINT `fk_credit_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`id`) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='信用流水';

-- ------------------------------------------------------------
-- 15. audit_log 后台审计
-- ------------------------------------------------------------
CREATE TABLE `audit_log` (
  `id`           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `admin_id`     BIGINT UNSIGNED NOT NULL,
  `target_type`  ENUM('item','user','category','tag','location','report','order','review') NOT NULL,
  `target_id`    BIGINT UNSIGNED NOT NULL,
  `action`       VARCHAR(30)     NOT NULL                 COMMENT 'approve/reject/disable/role_change/...',
  `before_value` VARCHAR(200)    DEFAULT NULL,
  `after_value`  VARCHAR(200)    DEFAULT NULL,
  `remark`       VARCHAR(200)    DEFAULT NULL,
  `ip`           VARCHAR(45)     DEFAULT NULL,
  `created_at`   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_target` (`target_type`,`target_id`),
  KEY `idx_admin_time` (`admin_id`,`created_at`),
  KEY `idx_ctime` (`created_at`),
  CONSTRAINT `fk_audit_admin` FOREIGN KEY (`admin_id`) REFERENCES `user` (`id`) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='后台操作审计';

-- ------------------------------------------------------------
-- 16. message 站内信
-- ------------------------------------------------------------
CREATE TABLE `message` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`    BIGINT UNSIGNED NOT NULL,
  `type`       ENUM('order','audit','report','system','reminder') NOT NULL,
  `title`      VARCHAR(60)     NOT NULL,
  `content`    VARCHAR(300)    DEFAULT NULL,
  `ref_type`   VARCHAR(20)     DEFAULT NULL               COMMENT 'order/item/report',
  `ref_id`     BIGINT UNSIGNED DEFAULT NULL,
  `is_read`    TINYINT(1)      NOT NULL DEFAULT 0,
  `created_at` DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_user_read_time` (`user_id`,`is_read`,`created_at`),
  CONSTRAINT `fk_msg_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`id`) ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='站内信';

-- ============================================================
-- 说明
-- 1) 账号（admin / auditor）由 `node scripts/seed.js` 用 bcrypt 创建，
--    不在 SQL 里写死密码哈希。默认：admin / admin@12345（首次登录强制改密）。
-- 2) 字典数据（分类/标签/地点）见 seed.sql。
-- 3) 商品、用户、评价不物理删除；分类删除前必须迁移商品（应用层实现）。
-- ============================================================
