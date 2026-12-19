@echo off
title 楼里清 · 校园二手交易平台 一键启动
cd /d "%~dp0"

echo ==========================================================
echo        楼里清 · 校园二手交易平台   一键启动
echo        前端 Vue3+Vite :5173   后端 Express :3000
echo ==========================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [X] 没有找到 node。请先安装 Node.js LTS: https://nodejs.org/
  echo     安装完成后重新双击本文件。
  pause
  exit /b 1
)
for /f "delims=" %%v in ('node -v') do echo [0/3] Node 版本 %%v

echo [1/3] 检查 MySQL 127.0.0.1:3306 ...
set MYSQLADMIN=D:\bin\mysqladmin.exe
"%MYSQLADMIN%" -uroot --connect-timeout=2 ping >nul 2>nul
if not errorlevel 1 goto dbok

echo       MySQL 未运行，正在启动（约 10 秒）...
if not exist "D:\bin\mysqld.exe" goto dbfail
start "MySQL 8.4" /min "D:\bin\mysqld.exe" --defaults-file=D:\my.ini
for /l %%i in (1,1,25) do (
  timeout /t 1 /nobreak >nul
  "%MYSQLADMIN%" -uroot --connect-timeout=2 ping >nul 2>nul
  if not errorlevel 1 goto dbok
)
goto dbfail

:dbfail
echo [X] MySQL 启动失败，请看错误日志 D:\MySQLData\ZHANG.err
pause
exit /b 1

:dbok
echo       MySQL 已就绪

echo [2/3] 启动前后端（同一个窗口，端口 3000 + 5173）...
start "楼里清-运行中" /d "%~dp0" cmd /k npm run dev

echo [3/3] 等待 12 秒后打开浏览器 ...
timeout /t 12 /nobreak >nul
start "" http://localhost:5173/login

echo.
echo ----------------------------------------------------------
echo  地址: http://localhost:5173/login
echo  账号: 管理员 20261201041 / admin@12345  （看板、用户、字典）
echo        审核员 20261209999 / auditor@12345 （商品审核、举报）
echo        学生   20261201001 / student@123    （发布、下单、评价）
echo ----------------------------------------------------------
echo  停服务：到「楼里清-运行中」窗口按 Ctrl+C，
echo          或直接关掉那个窗口。
echo ----------------------------------------------------------
pause