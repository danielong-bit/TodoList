@echo off
chcp 65001 >nul 2>nul
setlocal enabledelayedexpansion
title QuietDesk Todo — Windows 11 启动器
cd /d "%~dp0"

echo =====================================================================
echo           QuietDesk Todo — Windows 11 桌面版智能启动器
echo =====================================================================
echo.

:: 1. 检查电脑是否已安装 Node.js
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [提示] 检测到当前电脑尚未安装 Node.js 环境。
    echo.
    echo -----------------------------------------------------------------
    echo  方式 A: 【免安装直接运行】
    echo  正在为您自动调用 Windows 内置 Edge 独立应用小窗...
    echo -----------------------------------------------------------------
    echo.
    start "" msedge.exe --app="http://127.0.0.1:3000" --window-size=440,720
    echo 已为您打开独立小窗！
    echo （如需使用真正的全屏置顶与托盘版，请前往 https://nodejs.org 安装 Node.js 后重试）
    echo.
    pause
    exit /b 0
)

:: 2. 如果已安装 Node.js，执行完整 Electron 桌面悬浮窗逻辑
echo [1/3] 检查并安装项目依赖...
if not exist node_modules (
    echo 正在安装依赖包，请稍候（通常需要 1 分钟）...
    call npm install
    if %errorlevel% neq 0 (
        echo [警告] 依赖安装可能遇到网络问题，正在尝试继续启动...
    )
) else (
    echo 依赖项已就绪。
)

echo.
echo [2/3] 检查桌面界面构建文件...
if not exist dist\index.html (
    echo 正在首次构建界面资源...
    call npm run build
)

echo.
echo [3/3] 正在启动 Windows 11 桌面半透明悬浮窗与托盘...
call npx --yes electron electron/main.cjs
if %errorlevel% neq 0 (
    echo.
    echo [提示] 若未能启动 Electron，可能是首次下载组件被杀毒软件或网络拦截。
    echo 正在为您切换为本地独立窗口模式...
    start "" /b npm run dev
    timeout /t 2 /nobreak >nul
    start "" msedge.exe --app="http://127.0.0.1:3000" --window-size=440,720
)

echo.
echo 程序运行已结束或窗口已关闭。
pause
