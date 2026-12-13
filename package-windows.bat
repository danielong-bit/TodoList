@echo off
chcp 65001 >nul
title QuietDesk Todo — Windows EXE 打包工具 (Google Drive Sync)
echo ============================================================================
echo   QuietDesk Todo — Windows 11 桌面端 EXE 打包构建脚本
echo   已集成 Google Drive (appDataFolder) OAuth 2.0 Loopback + PKCE 同步引擎
echo ============================================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [错误] 未检测到 Node.js 环境，请先从 https://nodejs.org 安装 Node.js LTS。
  pause
  exit /b 1
)

echo [1/3] 正在编译前端生产资源 (npm run build)...
call npm run build
if %errorlevel% neq 0 (
  echo [错误] 前端构建失败，请检查控制台日志。
  pause
  exit /b 1
)

echo.
echo [2/3] 正在检查并调用 electron-builder 打包 Windows 可执行文件 (.exe)...
call npx --yes electron-builder --win portable nsis --config.appId=com.quietdesk.todo --config.productName="QuietDesk Todo" --config.directories.output=release-windows --config.files="dist/**/*" --config.files="electron/**/*" --config.files="package.json"

echo.
echo [3/3] 打包完成！输出目录：.\release-windows\
pause
