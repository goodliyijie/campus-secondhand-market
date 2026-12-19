# 楼里清 · 校园二手交易平台

面向本校学生的闲置流转 Web 应用。基于 **Vue3 + Vue Router + Pinia + Element Plus + Axios** 与 **Node.js（Express）+ JWT + MySQL** 实现前后端分离，覆盖注册登录、商品发布与审核、图片上传、商品管理、下单支付、自提/面交履约、评价信用、举报处置、后台管理和数据看板。

## 技术栈

| 层 | 技术 |
|---|---|
| 前端 | Vue 3、Vue Router 4、Pinia 2、Element Plus 2、Axios、Vite 4 |
| 后端 | Node.js、Express 4、JWT、bcryptjs、mysql2、cookie-parser、express-rate-limit |
| 数据库 | MySQL 5.7 / 8.0，16 张业务表，26 个外键 |
| 文件上传 | 后端校验后保存到 `server/uploads`，通过 `/uploads` 静态托管；支持 JPG / PNG / WebP / GIF，单张不超过 4MB |

## 一键启动

前置条件：已安装 Node.js 18+、npm，并已启动本机 MySQL。

```bash
# 首次部署（安装依赖、初始化数据库、执行迁移、写入演示数据）
npm run setup

# 启动后端 + 前端（一条命令）
npm run dev
```

启动后：

- 前端：<http://localhost:5173/login>
- 后端：<http://localhost:3000/api>
- 健康检查：<http://localhost:3000/api/health>

Windows 也可以直接双击根目录的 `启动项目.bat`：它会检查本机 MySQL，缺少依赖或 `.env` 时自动执行 `npm run setup`，然后启动前后端并打开登录页。学校电脑没有 `D:\启动MySQL.bat` 时，请先确认本机 MySQL 服务已经启动，再运行这个批处理或直接执行 `npm run dev`。

如果本机 MySQL 的 root 账号设置了密码，请先把密码填到 `server/.env` 的 `DB_PASSWORD`（当前示例默认为空密码），再执行 `npm run setup`。`npm run setup` 会自动完成：

1. 缺少 `server/.env` 时从 `.env.example` 复制；
2. 缺少依赖时分别在 `server/`、`web/` 执行 `npm install`；
3. 执行 `init-db`（全新库自动建表，已有库保留数据）；
4. 执行 `migrate`（为已有库补齐新增列/索引）；
5. 执行 `seed-demo`（写入 4 条基础演示商品）和 `seed:demo100`（写入 100 件批量演示数据）。

### 手动启动（可选）

```bash
cd server
npm install
copy .env.example .env
npm run init-db -- --reset
npm run migrate
npm run seed-demo
npm run seed:demo100
npm start
```

另开终端：

```bash
cd web
npm install
npm run dev
```

## 演示账号

| 角色 | 学号 | 密码 | 说明 |
|---|---|---|---|
| 管理员 | 20261201041 | admin@12345 | 首次登录强制改密，改完进入 `/admin/dashboard` |
| 审核员 | 20261209999 | auditor@12345 | 商品审核、举报处置 |
| 学生 | 20261201001 | student@123 | 演示卖家 / 买家账号 |

注册演示名单里还有 `20261201002 李四`、`20261201003 王五`，用于验证“学号 + 姓名与班级名单完全一致才能注册”。

## 100 件批量演示数据

用于答辩演示，一次生成覆盖所有页面的数据。`npm run setup` 已经会自动执行该脚本；如果数据库已经初始化、只想单独重建这一批数据，也可以手动执行：

```bash
npm run seed:demo100
```

会写入 100 件带 `【百件演示】` 标记的商品，以及配套数据：

- 70 件在售、6 件待审核、4 件已驳回、4 件已下架、6 件已预订、10 件已售出；
- 6 笔进行中订单、10 笔已完成订单、7 笔历史取消/退款订单；
- 10 条评价、8 条举报（4 待处理、2 成立、2 驳回）；
- 8 个新增演示学生账号（学号 `20261201101`–`20261201108`，密码统一为 `student@123`，其中 `20261201108 何雨` 为禁用状态）；
- 每件商品生成独立的 `server/uploads/batch-demo-*.svg` 占位图。

当前演示账号 `张三（20261201001）` 会拥有多种状态的商品和订单，方便直接演示“我的发布 / 我的订单 / 我的信用”。

需要重建这一批演示数据时：

```bash
npm run seed:demo100 -- --reset
```

该命令只清理带 `【百件演示】` 标记的商品及其订单、评价、举报、信用流水和对应图片，不影响其他已有数据。

## 已实现功能

- **登录与权限**：学号 + 密码登录、名单注册、bcrypt 加密、JWT access/refresh、刷新轮换、强制改密、学生/审核员/管理员三角色、前后端双层校验。
- **商品管理**：发布、列表筛选与分页、关键字搜索、详情、编辑、下架、重新上架、删除、审核通过/驳回。
- **图片上传**：发布/编辑页选择本地图片上传，成功后立即回显；后端校验 MIME、文件头和大小，文件写入 `server/uploads`。
- **订单交易**：预约下单、支付窗口倒计时、模拟支付、卖家确认、投递、自提码/面交码核销、取消与超时处理。
- **评价与信用**：订单完成后的评价、信用流水、口碑分和信用分展示。
- **举报与后台**：商品举报、审核员处置、用户启用/禁用、角色调整、密码重置、分类/标签/点位维护、审计日志。
- **数据看板**：待审核/进行中订单/成交额/举报等指标，近 30 天成交趋势、交割方式分布和货架治理统计。

### “我的发布”

登录后从顶部导航进入“我的发布”（`/me/items`），可以：

- 查看全部/待审核/在售/已预订/已售出/已下架/已驳回商品；
- 编辑待审核、在售、已下架或被驳回的商品，保存后重新进入待审核；
- 下架在售商品、重新上架已下架/被驳回商品；
- 删除自己发布的商品（有在途订单或处于预订状态时会被后端拒绝）。

删除采用软删除：保留订单和历史引用，但不再出现在公开列表、详情、审核队列和后台货架统计中。

## 目录结构

```text
校园二手交易平台/
├── package.json           # 根级 setup / dev 一键脚本
├── scripts/
│   ├── setup.mjs          # 初始化依赖、数据库与演示数据
│   └── dev.mjs            # 同时启动后端与前端
├── schema.sql             # 16 张表（MySQL 5.7 / 8.0）
├── seed.sql               # 分类、标签、地点字典
├── admin_account.sql      # 初始管理员账号
├── server/
│   ├── src/modules/       # auth / item / order / review / report / upload / admin / catalog
│   ├── scripts/           # init-db / migrate / seed-demo / seed-demo-100 / test-*
│   └── uploads/           # 上传图片（运行时目录，已加入 .gitignore）
├── web/
│   └── src/
│       ├── api/           # 请求封装与图片上传
│       ├── views/         # 发布/编辑、我的发布、订单、后台、看板等页面
│       ├── components/    # 公共组件
│       ├── router/        # 路由与守卫
│       └── stores/        # Pinia 状态
├── prototype/             # 低保真页面原型
└── docs/                  # PRD、接口清单、数据库设计、流程图等设计文档
```

## 数据库与接口

- 初始化数据库：`npm run setup`，或 `npm --prefix server run init-db`；
- 重建表结构：`npm --prefix server run init-db -- --reset`；
- 已有库补列：`npm --prefix server run migrate`；
- 写入演示数据：`npm --prefix server run seed-demo`；
- 写入 100 件批量演示数据：`npm run seed:demo100`。

后端统一前缀 `/api`，响应体为 `{ code, message, data, traceId }`，`code = 0` 成功。新增接口：

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/upload/image` | 登录后上传图片（JSON dataURL，后端落盘为 JPG/PNG/WebP/GIF） |
| DELETE | `/items/:id` | 卖家删除自己的商品（软删除，禁止在途订单） |
| GET | `/me/items` | 当前用户“我的发布”列表 |
| PUT | `/items/:id` | 编辑自己的商品，保存后重新待审核 |

更多接口说明见 `docs/接口清单.md`。

## 环境变量

`server/.env` 不提交仓库，由 `.env.example` 复制：

```dotenv
NODE_ENV=development
PORT=3000

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=loulqing

JWT_ACCESS_SECRET=change-me
JWT_ACCESS_TTL=2h
```

## 测试与回归脚本

```bash
# 需先启动后端和 MySQL
cd server
npm run test:auth
```

`server/tests/auth.test.js` 覆盖登录、注册、锁定、禁用、刷新轮换、登出、改密和权限场景。`server/scripts/test-*.js` 还提供商品、订单、履约、评价、举报、看板、字典和后台用户等接口回归脚本：

```bash
cd server
node scripts/test-item.js
node scripts/test-order.js
node scripts/test-fulfill.js
node scripts/test-review.js
node scripts/test-report.js
node scripts/test-dashboard.js
node scripts/test-dict.js
node scripts/test-admin-users.js
node scripts/test-timeout.js
```

## 已知未实现

以下能力不在本次考核必做模块内，当前代码中仍为占位或未接入：

- 收藏按钮仍提示后续实现，未开放收藏接口；
- 站内消息、找回密码/重置申请；
- 原型中提到的 Excel 批量上架（当前已完成图片上传，按二选一要求不重复做导入导出）。

## 代码分工与 AI 辅助说明

代码按五部分归档：

- 成员 A / 后端 A：订单、支付、履约、评价、信用、举报处置；
- 成员 B / 后端 B：认证、商品、分类、后台、数据库与后端基础设施；
- 成员 C / 前端 A：首页、详情、发布/编辑、订单、信用与交易组件；
- 成员 D / 前端 B：登录注册、管理后台、路由、API、Pinia、样式与前端工程配置；
- 第 5 部分：AI 生成/辅助代码，包括图片上传、“我的发布”、100 件演示数据、一键初始化/启动和本轮缺陷修复。

源码中使用 `[AI-GENERATED]` 标记 AI 生成或改写的代码块；根目录 `package.json` 使用 `_aiGenerated` 字段，`启动项目.bat` 使用 `REM` 标记。完整清单、文件归属和答辩说明见 [docs/代码分工与AI标注.md](docs/代码分工与AI标注.md)。

> 答辩前每位成员都需要能解释自己负责的模块，也要理解本模块内被 AI 标注的代码；AI 辅助使用情况需按课程要求如实声明。

## 开发说明

- 上传图片保存在 `server/uploads/`，`seed-demo` 会生成 4 张基础演示 SVG，`seed:demo100` 会额外生成 100 张 `batch-demo-*.svg`；该目录已加入 `.gitignore`。
- 前端 `vite.config.js` 已代理 `/api` 与 `/uploads` 到后端 `127.0.0.1:3000`，因此上传后的图片可以直接通过 `/uploads/...` 回显。
- 任意角色登录后都能进入 `/publish` 发布自己的闲置；审核员/admin 不审核自己发布的商品。
