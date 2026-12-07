# 楼里清 · 校园二手交易平台

Vue3 + Express + MySQL 的校园闲置流转平台课程项目。当前完成 **F1 登录与身份**（文档《业务流程与接口说明》V1.0 第 3.1 节、第 4.2 节），包含认证后端、登录/注册/改密页面、路由守卫与静默续期。

## 目录结构

```
campus-secondhand-market/
├── schema.sql              # 16 张表（MySQL 8.0 / 5.7 兼容）
├── seed.sql                # 分类 / 标签 / 地点字典
├── admin_account.sql       # 初始管理员（bcrypt 哈希，首次登录强制改密）
├── server/                 # 后端：Express + JWT + bcrypt + mysql2
│   ├── .env.example
│   ├── scripts/init-db.js  # 一键初始化库与账号
│   ├── src/modules/auth/   # 登录 / 注册 / 刷新 / 登出 / me / 改密
│   └── tests/auth.test.js  # 15 项接口测试
└── web/                    # 前端：Vue3 + VueRouter + Pinia + ElementPlus + Axios
    └── src/
        ├── api/http.js     # 统一响应、错误归一、单飞刷新
        ├── stores/auth.js  # access token 仅存内存
        ├── router/index.js # 角色分流与守卫
        └── views/          # S01 登录、S02 注册、改密、S13 403/404
```

## 快速开始

> 本机 MySQL 未注册为 Windows 服务时，先用 phpstudy 面板启动 MySQL，或命令行启动：
> `D:\phpstudy_pro\Extensions\MySQL5.7.26\bin\mysqld.exe --defaults-file=D:\phpstudy_pro\Extensions\MySQL5.7.26\my.ini`

```bash
# 1. 数据库（本机 phpstudy MySQL 5.7.26，root/root）
cd server
copy .env.example .env      # 按本机修改 DB_PASSWORD
npm install
npm run init-db             # 首次；重建表用 npm run init-db -- --reset

# 2. 后端
npm start                   # http://localhost:3000/api

# 3. 前端（另开终端）
cd ../web
npm install
npm run dev                 # http://localhost:5173/login
```

### 演示账号

| 角色 | 学号 | 密码 | 登录后落地 |
| --- | --- | --- | --- |
| 管理员 | 20261201041 | admin@12345 | 首次登录强制改密，改完进入 `/admin/dashboard` |
| 学生 | 20261201001 | student@123 | `/`（S03 首页占位） |

注册演示：名单里有 `20261201002 李四`、`20261201003 王五`，可用它们验证“姓名与名单一致才能建号”。

## 登录模块实现要点（对照文档）

| 文档规则 | 实现位置 | 说明 |
| --- | --- | --- |
| 只用学号登录，10–12 位数字、密码 8–20 位 | `server/src/utils/validation.js` + 登录页表单校验 | 前后端双重校验，400 返回 `fields` 逐项标红 |
| 注册须与班级名单（学号 + 姓名）完全匹配 | `auth.service.register` 查 `student_roster` | 不匹配 422 / 子码 1001；已注册 409 / 1007；不接收 role 字段，role 固定 student |
| 连续失败 5 次锁定 15 分钟 | `auth.service.registerFailure` | 第 5 次直接返回 429 / 1003，`remainingSeconds` 供前端倒计时 |
| 失败提示统一为“学号或密码错误”，不暴露账号是否存在 | `login` | 账号不存在时也执行一次 bcrypt 比对，响应时间与提示口径一致 |
| 禁用账号即使密码正确也拒绝 | `login` + `requireAuth` | 403 / 1004；每次请求回查 `user.status`，不依赖 token 有效期 |
| access 2 小时、refresh 7 天 httpOnly Cookie | `session.js` | access 是 JWT（含 uid、role）；refresh 为 48 字节随机串，库内只存 SHA-256 |
| refresh 轮换、禁用/改密/改角色撤销会话 | `auth.service.refresh` / `changePassword` | 事务内撤销旧会话 + 写新会话，旧 token 立即失效 |
| access 过期由拦截器单飞刷新 | `web/src/api/http.js` | 并发 401 只触发一次 `/auth/refresh`，失败才清状态并跳登录带回跳地址 |
| access 只存内存，刷新页面静默恢复 | `web/src/stores/auth.js` | token 不进 localStorage；启动时用 refresh Cookie 恢复 |
| 按角色分流 | `config.roleHome` + 路由守卫 | student → `/`，auditor → `/admin/reports`，admin → `/admin/dashboard`；越权访问进 `/403` |
| 管理员重置后强制改密 | `must_change_password` + 路由守卫 | 登录后被拦到 `/change-password?forced=1`，改密成功撤销全部会话 |

### 认证接口

统一前缀 `/api`，响应体 `{ code, message, data, traceId }`，`code=0` 成功。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/auth/login` | 学号 + 密码，返回 accessToken、expiresIn、user、homePath，并写 refresh Cookie |
| POST | `/auth/register` | 名单校验建号，不返回任何凭证 |
| POST | `/auth/refresh` | 用 Cookie 换新 access 并轮换 refresh |
| POST | `/auth/logout` | 撤销当前会话并清 Cookie |
| GET | `/auth/me` | 当前用户档案（需 Bearer） |
| PATCH | `/auth/password` | 旧密码校验 + 强度校验，改后撤销全部会话 |
| GET | `/health` | 服务与数据库连通性 |

### 错误码

| code | HTTP | 含义 |
| --- | --- | --- |
| 1001 | 422 | 学号不在名单 / 姓名不匹配（`data.field` 指出字段） |
| 1002 | 401 | 学号或密码错误（`data.attemptsLeft` 剩余次数） |
| 1003 | 429 | 账号锁定（`data.remainingSeconds`、`lockedUntil`） |
| 1004 | 403 | 账号被禁用 |
| 1005 | 401 | refresh 失效 / 已撤销 |
| 1006 | 400 | 参数格式错误（`data.fields`） |
| 1007 | 409 | 学号已被注册 |
| 1008 | 400 | 密码强度不足 |
| 1009 | 401 | 未登录 / access 无效 |
| 1012 | 429 | IP 维度限流 |
| 5000 | 500 | 服务端异常 |

## 测试

```bash
# 需先启动后端
cd server
npm run test:auth
```

覆盖 15 项：登录成功/格式错误/密码错误/不存在学号口径一致/5 次锁定/禁用、注册名单不匹配/姓名不匹配/弱密码/建号成功/重复注册、刷新轮换与旧 token 失效/me 鉴权与禁用即时生效/登出撤销、改密与全会话失效。

前端浏览器流程已手工验证：登录 → 首页 → 刷新静默恢复 → 登出 → 禁用态整卡提示 → 管理员强制改密 → 学生越权进 `/403` → 注册姓名不匹配标红。

## 与原始 SQL 的两处必要调整

1. `admin_account.sql` 原先使用 MySQL 8.0.19+ 的 `INSERT ... AS new_row` 行别名语法，本机 5.7.26 无法执行；改为 `ON DUPLICATE KEY UPDATE ... VALUES()`，5.7/8.0 均可运行。
2. 文档要求登录密码 8–20 位，而原脚本的初始密码为 5 位 `admin`，会被前端校验拦下；现按 `schema.sql` 注释统一为 `admin@12345`（bcrypt cost=10，`must_change_password=1`）。

## 文档索引

第 12 周冻结的设计文档与原型已收入本仓库，代码与文档同源，便于对照与答辩。

| 文档 | 路径 | 用途 |
| --- | --- | --- |
| 产品需求文档（PRD） | `docs/PRD.md` | 定位、范围、角色、流程、规则、验收标准 |
| 界面需求规格 | `docs/UI-Spec.md` | 13 页 + 6 弹窗，73 条编号需求 |
| 接口清单 | `docs/接口清单.md` | 约 60 个端点、权限矩阵、幂等清单 |
| 前端架构与路由 | `docs/前端架构与路由.md` | 路由表、7 条守卫、组件划分、Pinia |
| 需求冻结清单 | `docs/需求冻结清单.md` | P0/P1/不做清单与变更规则 |
| 数据库设计说明 | `docs/数据库设计说明.md` | 16 张表逐字段说明、索引与外键策略 |
| 业务流程与接口说明 | `docs/业务流程与接口说明.docx` | 十条流程图 + 七段式接口描述 |
| 业务流程图 | `docs/flows/` | F1–F10 各一张 SVG 与 PNG |
| ER 图 | `docs/ER图.svg` / `docs/ER图.png` | 16 表关系图 |
| 周报①（模板版） | `docs/周报01-模板版.md` | 第 12 周周报，按课程模板填写 |
| 数据库连接说明 | `docs/DataGrip连接说明.md` | DataGrip 连接参数与排错 |

**低保真原型**：`prototype/index.html`，浏览器直接打开，13 屏可点击，每屏带空/错/加载态与跳转说明（支持 `#s9` 直达某屏）。

## 本机环境适配说明

开发过程中踩到三个环境坑，已固定处理方式，队友复现时不必再排查：

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 启动前端报 `An Application Control policy has blocked this file`（`rollup.win32-x64-msvc.node`） | Windows 11「智能应用控制」强制拦截未签名原生模块 | 前端固定 **Vite 4 + Rollup 3**（纯 JS，无 `.node` 原生模块）。若系统关闭了智能应用控制，可自行升级到 Vite 5 |
| 后端连接数据库报 `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED` | MySQL 8 的 `caching_sha2_password` 在非 TLS 连接下需允许取公钥 | `src/db/pool.js` 与测试文件均已设置 `allowPublicKeyRetrieval: true` |
| 连续跑测试出现大量 429 | 登录接口默认 30 次/10 分钟，测试一轮就会打满 | 限流阈值改为环境变量 `LOGIN_RATE_LIMIT` / `REGISTER_RATE_LIMIT`，开发环境在 `.env` 里放宽 |

`server/.env` 不入库（`.gitignore` 已忽略），新机器复制 `.env.example` 后按本机填写 `DB_PASSWORD`。

## 尚未实现（后续流程）

`/auth/reset-request`、`/auth/reset-password` 未实现：平台不收集手机号与邮箱，找回密码走管理员重置（重置后 `must_change_password=1` 强制改密）。商品、订单、评价、举报、后台各接口属于 F2–F10，不在本次登录开发范围内。
