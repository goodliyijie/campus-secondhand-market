# 数据库与 DataGrip 连接说明

## 一、当前状态（已在本机建好）

| 项 | 值 |
|---|---|
| MySQL 版本 | 8.0.45（便携版，不装系统服务、不改注册表） |
| 安装位置 | `loulqing\mysql\mysql-8.0.45-winx64` |
| 数据目录 | `loulqing\mysql-data` |
| 端口 | **3307**（刻意不用 3306，避免和你以后装的 MySQL 冲突） |
| 监听地址 | 127.0.0.1（仅本机可连） |
| 数据库名 | `loulqing` |
| 已导入 | 16 张表、26 个外键、字典数据（分类 20 / 标签 12 / 地点 7） |

## 二、DataGrip 连接参数

| 字段 | 值 |
|---|---|
| Host | `127.0.0.1` |
| Port | `3307` |
| User | `loulqing` |
| Password | `loulqing@2026` |
| Database | `loulqing` |
| URL（自动生成） | `jdbc:mysql://127.0.0.1:3307/loulqing` |

> 备用账号：`root`，密码为空（仅本机开发用，便于应急；正式环境请改密码）。

## 三、DataGrip 操作步骤

1. 打开 DataGrip（JetBrains Toolbox 里启动 `DataGrip 2026.3`）。
2. 左侧 **Database Explorer** 面板 → 点 **+** → **Data Source** → **MySQL**。
3. 在右侧表单填写：
   - **Host**：`127.0.0.1`
   - **Port**：`3307`
   - **User**：`loulqing`
   - **Password**：`loulqing@2026`
   - **Database**：`loulqing`
4. 首次连接会提示 **Download missing driver files**，点 **Download**（约 30MB，一次即可）。
5. 点 **Test Connection**：
   - 显示绿色 “Successfully connected” → 点 **OK**。
   - 若报 `Connection refused`，说明 MySQL 没启动，见第五节。
6. 展开左侧 `loulqing` → **public** / 默认 schema → 能看到 16 张表：
   `user`、`student_roster`、`user_session`、`category`、`tag`、`location`、
   `item`、`item_tag`、`favorite`、`trade_order`、`review`、`review_tag`、
   `report`、`credit_log`、`audit_log`、`message`。
7. 建议设置默认 schema：右键数据源 → **Properties** → **Schemas** → 勾选 `loulqing`，
   这样新建查询不用每次写库名前缀。
8. 双击任意表即可看数据；右键表 → **Jump to Query Console** 可直接写 SQL。

## 四、在 DataGrip 里重跑建表脚本

1. 打开 `loulqing\db\schema.sql`（DataGrip 会识别为 SQL 文件）。
2. 右上角选择数据源为刚建的 `loulqing@127.0.0.1`。
3. 全选后点绿色三角 **Execute**（Ctrl+Enter）。
4. 再对 `loulqing\db\seed.sql` 做同样操作。

> `schema.sql` 开头有 `DROP TABLE IF EXISTS`，重复执行等于重建空表，注意会清数据。

## 五、启动与停止

**启动**：双击 `loulqing\start-mysql.cmd`（窗口里的提示可以忽略，启动后关闭窗口不影响）。

**停止**：双击 `loulqing\stop-mysql.cmd`。

**检查是否在跑**：DataGrip 里 Test Connection；或命令行执行
`netstat -ano | findstr 3307`。

> 目前这台机器上 MySQL 是我在后台启动的进程，**关掉本次会话后可能需要重新双击 start-mysql.cmd**。
> 想开机自启，可以把 `start-mysql.cmd` 的快捷方式放进
> `C:\Users\33902\AppData\Roaming\Microsoft\Windows\Start Menu\Programs\Startup`。

## 六、常见问题

| 现象 | 原因 | 处理 |
|---|---|---|
| `Connection refused` / 10061 | 服务没启动 | 双击 `start-mysql.cmd`，等 5 秒再试 |
| `Access denied for user` | 账号或密码错 | 用 `loulqing` / `loulqing@2026`；注意端口是 3307 |
| `Host is not allowed to connect` | 用了 `localhost` 且解析异常 | 统一用 `127.0.0.1` |
| 端口 3307 被占用 | 上次没关干净 | 任务管理器结束 `mysqld.exe`，或改 `my.ini` 的 `port` |
| 中文显示乱码 | 连接字符集不对 | 连接 → **Advanced** → 添加 `characterEncoding=utf8`；或在 SQL 控制台先执行 `SET NAMES utf8mb4;` |
| 忘记 root 密码 | — | 便携版无服务，删掉 `mysql-data` 重新 `--initialize-insecure` 即可（会丢数据） |

## 七、命令行方式（备用）

```powershell
cd C:\Users\33902\Documents\deepseek-harness\default-workspace\loulqing
.\mysql\mysql-8.0.45-winx64\bin\mysql.exe -h 127.0.0.1 -P 3307 -u loulqing -p loulqing
```

导出备份：

```powershell
.\mysql\mysql-8.0.45-winx64\bin\mysqldump.exe -h 127.0.0.1 -P 3307 -u root --databases loulqing > backup.sql
```

恢复：

```powershell
.\mysql\mysql-8.0.45-winx64\bin\mysql.exe -h 127.0.0.1 -P 3307 -u root < backup.sql
```

## 八、应用后端怎么连

`.env` 里这样写（与 `docs/前端架构与路由.md` 的环境变量一致）：

```
DB_HOST=127.0.0.1
DB_PORT=3307
DB_USER=loulqing
DB_PASSWORD=loulqing@2026
DB_NAME=loulqing
```

> 注意端口是 **3307**，不是默认的 3306。如果后面换成自己装的 MySQL，把这里和 `my.ini` 一起改。
