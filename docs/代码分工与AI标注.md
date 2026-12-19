# 五人代码分工与 AI 生成标注

> 本文档由 AI 协助整理，用于说明项目代码的五部分归属。
> 组员姓名、学号、GitHub 账号请由小组自行替换到下方表格中。
> 四人角色沿用《答辩-四人分工.md》中的后端 A、后端 B、前端 A、前端 B。

## 一、五部分总览

| 部分 | 归属 | 主要范围 | 代码入口 |
|---|---|---|---|
| 第 1 部分 | 成员 A / 后端 A | 订单、支付、履约、评价、信用、举报处置 | `server/src/modules/order/`、`review/`、`report/`、`utils/credit.js` |
| 第 2 部分 | 成员 B / 后端 B | 认证、商品、分类/标签/点位、后台、数据库、中间件、后端基础设施 | `server/src/modules/auth/`、`item/`、`catalog/`、`admin/`、`middleware/`、`db/`、`config/`、`app.js` |
| 第 3 部分 | 成员 C / 前端 A | 首页、详情、发布/编辑、收银台、订单、信用、交易组件 | `web/src/views/HomeView.vue`、`ItemDetailView.vue`、`PublishView.vue` 等 |
| 第 4 部分 | 成员 D / 前端 B | 登录注册、管理后台、路由、API 封装、Pinia、公共组件、样式、前端工程配置 | `web/src/views/LoginView.vue`、`web/src/views/admin/`、`web/src/api/`、`web/src/router/`、`web/src/stores/` |
| 第 5 部分 | AI 生成/辅助 | 图片上传、我的发布、100 件演示数据、一键初始化/启动、本轮缺陷修复 | 见第三节“AI 生成/辅助代码清单” |

> 归属原则：**先按文件和模块归属四人，文件中标有 `[AI-GENERATED]` 的具体代码块归第 5 部分**。没有标注的部分仍归对应成员。
> AI 部分不是独立文件夹，也不是可删除的临时代码，而是项目中正在使用的功能代码。

## 二、四人文件归属

### 成员 A：后端交易与信用

负责订单、支付、履约、评价、信用和举报处置：

- `server/src/modules/order/order.routes.js`
- `server/src/modules/order/order.controller.js`
- `server/src/modules/order/order.service.js`
- `server/src/modules/order/order.validation.js`
- `server/src/modules/review/review.routes.js`
- `server/src/modules/review/review.controller.js`
- `server/src/modules/review/review.service.js`
- `server/src/modules/report/report.routes.js`
- `server/src/modules/report/report.service.js`
- `server/src/utils/credit.js`
- `server/scripts/test-order.js`
- `server/scripts/test-fulfill.js`
- `server/scripts/test-review.js`
- `server/scripts/test-report.js`
- `server/scripts/test-timeout.js`

> 上述回归脚本中，仅“审核员测试密码统一”一行由 AI 修改，已标注 `[AI-GENERATED]`；业务断言和订单/评价/举报业务代码仍归成员 A。

### 成员 B：后端账号、商品、后台与基础设施

负责认证、商品、分类/标签/点位、后台、数据库和通用基础设施：

- `server/src/modules/auth/auth.routes.js`
- `server/src/modules/auth/auth.controller.js`
- `server/src/modules/auth/auth.service.js`
- `server/src/modules/auth/session.js`
- `server/src/modules/item/item.routes.js`
- `server/src/modules/item/item.controller.js`
- `server/src/modules/item/item.service.js`
- `server/src/modules/item/item.validation.js`
- `server/src/modules/catalog/catalog.routes.js`
- `server/src/modules/admin/dashboard.routes.js`
- `server/src/modules/admin/dashboard.service.js`
- `server/src/modules/admin/users.routes.js`
- `server/src/modules/admin/users.service.js`
- `server/src/modules/admin/dict.routes.js`
- `server/src/modules/admin/dict.service.js`
- `server/src/middleware/auth.js`
- `server/src/middleware/error.js`
- `server/src/middleware/trace.js`
- `server/src/db/pool.js`
- `server/src/config/index.js`
- `server/src/utils/errors.js`
- `server/src/utils/response.js`
- `server/src/utils/validation.js`
- `server/src/app.js`
- `server/src/server.js`
- `server/tests/auth.test.js`
- `server/scripts/init-db.js`
- `server/scripts/migrate.js`
- `server/scripts/seed-demo.js`
- `server/scripts/cleanup-test.js`
- `server/scripts/test-admin-users.js`
- `server/scripts/test-dashboard.js`
- `server/scripts/test-dict.js`
- `server/scripts/test-item.js`
- `schema.sql`
- `seed.sql`
- `admin_account.sql`
- `server/.env.example`
- `server/package.json`

> `item`、`admin`、`init-db`、`migrate`、`seed-demo`、`schema.sql` 等文件中由 AI 补充的软删除、删除分类、初始化审核员和演示图片目录代码，已按代码块标注 `[AI-GENERATED]`。

### 成员 C：前端交易链路

负责商品浏览、详情、发布/编辑、下单支付、订单、信用和交易组件：

- `web/src/views/HomeView.vue`
- `web/src/views/ItemDetailView.vue`
- `web/src/views/PublishView.vue`
- `web/src/views/CheckoutView.vue`
- `web/src/views/OrderDetailView.vue`
- `web/src/views/MyOrdersView.vue`
- `web/src/views/MyCreditView.vue`
- `web/src/components/ItemCard.vue`
- `web/src/components/BookingDialog.vue`
- `web/src/components/ReviewDialog.vue`

> `ItemDetailView.vue` 中的卖家“管理商品”入口，以及 `PublishView.vue` 中的图片上传、编辑模式、上传后回显等 AI 代码块，已标注 `[AI-GENERATED]`。

### 成员 D：前端账号后台与工程基础设施

负责登录注册、个人密码、后台页面、路由、API 封装、Pinia、公共组件、样式和前端工程配置：

- `web/src/views/LoginView.vue`
- `web/src/views/RegisterView.vue`
- `web/src/views/ChangePasswordView.vue`
- `web/src/views/ForbiddenView.vue`
- `web/src/views/NotFoundView.vue`
- `web/src/views/admin/DashboardView.vue`
- `web/src/views/admin/DictView.vue`
- `web/src/views/admin/ItemAuditView.vue`
- `web/src/views/admin/ReportsView.vue`
- `web/src/views/admin/UserManageView.vue`
- `web/src/components/AppHeader.vue`
- `web/src/components/AuthShell.vue`
- `web/src/components/ReportDialog.vue`
- `web/src/api/admin.js`
- `web/src/api/auth.js`
- `web/src/api/http.js`
- `web/src/api/item.js`
- `web/src/api/order.js`
- `web/src/api/report.js`
- `web/src/api/review.js`
- `web/src/router/index.js`
- `web/src/stores/auth.js`
- `web/src/styles/main.css`
- `web/src/App.vue`
- `web/src/main.js`
- `web/index.html`
- `web/vite.config.js`
- `web/package.json`
- `web/scripts/check-sfc.mjs`
- `prototype/index.html`

> `AppHeader.vue` 的“我的发布”入口、`router/index.js` 的 `/me/items` 与 `/publish/:id?` 路由、`api/item.js` 与 `api/admin.js` 的新接口、`main.css` 的主色调亮和标题样式修复、`DictView.vue` 的分类删除按钮已标注 `[AI-GENERATED]`。

## 三、AI 生成/辅助代码清单

### 3.1 整文件由 AI 生成

| 文件 | 用途 |
|---|---|
| `server/src/modules/upload/upload.routes.js` | 图片上传接口、文件头/大小校验、写入 `server/uploads` |
| `server/scripts/seed-demo-100.js` | 生成 100 件商品及配套订单、评价、举报、学生和信用流水 |
| `web/src/views/MyItemsView.vue` | “我的发布”页面，支持编辑、下架、重新上架和删除 |
| `scripts/setup.mjs` | 首次安装、初始化数据库、迁移和演示数据的一键脚本 |
| `scripts/dev.mjs` | 同时启动后端和前端的一键脚本 |
| `package.json` | 根目录一键命令入口，包含 `_aiGenerated` 字段 |
| `启动项目.bat` | Windows 通用启动脚本，包含 MySQL/Node 检查 |

### 3.2 在原有文件中由 AI 生成/修改的代码块

| 文件 | AI 生成/修改内容 |
|---|---|
| `server/src/app.js` | 上传静态目录、上传路由挂载、请求体解析顺序 |
| `server/src/config/index.js` | 上传目录和上传大小限制 |
| `server/src/modules/item/item.service.js` | 商品软删除字段、删除接口、详情/列表/审核/我的发布过滤 |
| `server/src/modules/item/item.controller.js` | 商品删除控制器 |
| `server/src/modules/item/item.routes.js` | `DELETE /items/:id` |
| `server/src/modules/admin/dashboard.service.js` | 看板统计排除软删除商品 |
| `server/src/modules/admin/dict.service.js` | 分类删除及安全校验 |
| `server/src/modules/admin/dict.routes.js` | 分类删除接口 |
| `server/scripts/init-db.js` | 全新库自动建表、审核员演示账号、初始化日志 |
| `server/package.json` | AI 补充 `migrate`、`seed:demo100` 等脚本命令 |
| `server/scripts/migrate.js` | `item.deleted_at` 与索引迁移 |
| `server/scripts/seed-demo.js` | 演示图片改存后端上传目录 |
| `server/scripts/test-item.js` | 商品删除、图片路径和审核员密码测试 |
| `server/scripts/test-dict.js` | 分类删除测试 |
| `server/scripts/test-fulfill.js` | 审核员测试账号密码统一 |
| `server/scripts/test-order.js` | 审核员测试账号密码统一 |
| `server/scripts/test-report.js` | 审核员测试账号密码统一 |
| `server/scripts/test-review.js` | 审核员测试账号密码统一 |
| `server/scripts/test-timeout.js` | 审核员测试账号密码统一 |
| `schema.sql` | `deleted_at` 字段和 `idx_seller_deleted` 索引 |
| `web/src/api/item.js` | 商品删除、图片上传辅助函数 |
| `web/src/api/admin.js` | 分类删除 API |
| `web/src/components/AppHeader.vue` | “我的发布”导航入口 |
| `web/src/router/index.js` | `/publish/:id?`、`/me/items` 路由 |
| `web/src/styles/main.css` | 主题主色调亮、Element Plus 主色变量、标题样式修复 |
| `web/src/views/ItemDetailView.vue` | 卖家“管理商品”入口和 `isOwner` 判断 |
| `web/src/views/PublishView.vue` | 图片上传、编辑模式、回填和上传后回显 |
| `web/src/views/admin/DashboardView.vue` | 图表颜色同步新主色 |
| `web/src/views/admin/DictView.vue` | 分类删除按钮和删除确认逻辑 |
| `web/vite.config.js` | `/uploads` 上传目录代理 |

### 3.3 文档类 AI 更新

以下不是运行时代码，但为如实记录 AI 辅助范围，单独列出：

- `README.md`：多次补充启动、演示数据和账号说明；
- `docs/接口清单.md`：补充图片上传、商品删除和分类删除接口；
- `docs/数据库设计说明.md`：补充 `item.deleted_at` 字段说明；
- 本文件 `docs/代码分工与AI标注.md`：由 AI 协助整理。

## 四、源码标记规则

项目源码统一使用以下标记：

| 文件类型 | 标记方式 | 示例 |
|---|---|---|
| JS / MJS | `// [AI-GENERATED] ...` | `// [AI-GENERATED] 商品删除接口` |
| Vue | `<!-- [AI-GENERATED] ... -->` 或 `// [AI-GENERATED]` | `<!-- [AI-GENERATED] 图片上传与回显 -->` |
| CSS | `/* [AI-GENERATED] ... */` | `/* [AI-GENERATED] 主色调亮 */` |
| SQL | `-- [AI-GENERATED] ...` | `-- [AI-GENERATED] 商品软删除字段` |
| BAT | `REM [AI-GENERATED] ...` | Windows 批处理内 |
| JSON | `_aiGenerated` 字段 | 根目录 `package.json` |

四名成员在答辩前应做到：

1. 能解释自己模块中未被 `[AI-GENERATED]` 标注的代码；
2. 能说明自己模块中 `[AI-GENERATED]` 代码的功能和调用关系；
3. 能现场演示上传图片、编辑商品、“我的发布”、100 件演示数据和后台审核/举报页面；
4. 在《项目成果交付清单》或报告文档中如实声明 AI 辅助使用情况；
5. 不把 `[AI-GENERATED]` 代码说成完全手写，也不把未标注的成员代码说成 AI 生成。
