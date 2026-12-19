@echo off
chcp 936 >nul
REM [AI-GENERATED] 本启动脚本的通用化改写由 AI 完成。
title 楼里清 · 校园二手交易平台 一键启动
cd /d "%~dp0"

echo ==========================================================
echo       楼里清 · 校园二手交易平台
echo       前端 Vue3+Vite :5173   后端 Express :3000
echo ==========================================================
echo.

if exist "C:\Program Files\nodejs\node.exe" set "PATH=C:\Program Files\nodejs;%PATH%"
if exist "D:\nodejs\node.exe" set "PATH=D:\nodejs;%PATH%"
where node >nul 2>nul
if errorlevel 1 (
  echo [X] 没有找到 Node.js。请先安装 Node.js 18/20/24，再重新运行。
  pause
  exit /b 1
)
for /f "delims=" %%v in ('node -v') do echo [0/3] Node 版本 %%v

echo [1/3] 检查 MySQL 127.0.0.1:3306 ...
netstat -ano | findstr ":3306" | findstr "LISTENING" >nul
if not errorlevel 1 goto db_ok

if exist "D:\bin\mysqld.exe" (
  echo       MySQL 未运行，尝试启动本机便携版...
  start "MySQL 8.4" /min "D:\bin\mysqld.exe" --defaults-file=D:\my.ini
  timeout /t 10 /nobreak >nul
  netstat -ano | findstr ":3306" | findstr "LISTENING" >nul
  if not errorlevel 1 goto db_ok
)

echo [X] MySQL 未启动。请先启动本机 MySQL 服务，再重新运行本脚本。
echo     如果使用便携 MySQL，请确认 3306 端口已监听。
pause
exit /b 1

:db_ok
echo       MySQL 已启动

if not exist "server\node_modules" goto needs_setup
if not exist "web\node_modules" goto needs_setup
if not exist "server\.env" goto needs_setup
echo [2/3] 依赖和环境已存在，跳过初始化
goto run

:needs_setup
echo [2/3] 首次运行，正在安装依赖并初始化数据，可能需要几分钟...
call npm run setup
if errorlevel 1 (
  echo [X] 初始化失败，请检查 server\.env 中的数据库账号密码。
  pause
  exit /b 1
)

:run
echo [3/3] 启动前端和后端...
start "楼里清-前后端" /d "%~dp0" cmd /k npm run dev
timeout /t 12 /nobreak >nul
start "" http://localhost:5173/login

echo.
echo ----------------------------------------------------------
echo  地址: http://localhost:5173/login
echo  管理员: 20261201041 / admin@12345
echo  审核员: 20261209999 / auditor@12345
echo  学生:   20261201001 / student@123
echo ----------------------------------------------------------
echo  停止服务: 在“楼里清-前后端”窗口按 Ctrl+C
echo.
pause
