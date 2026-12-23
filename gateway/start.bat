@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo 没有找到 Node.js，请先到 https://nodejs.org 安装 & pause & exit /b 1)
start "" http://127.0.0.1:9001/
:run
node gateway.mjs %*
if %errorlevel%==0 goto end
if %errorlevel%==2 goto end
echo 网关意外退出，2 秒后自动重启……
timeout /t 2 /nobreak >nul
goto run
:end
pause
