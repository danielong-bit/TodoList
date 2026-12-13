@echo off
chcp 65001 >nul
title QuietDesk Todo — Android APK 打包工具 (Google Drive Sync)
echo ============================================================================
echo   QuietDesk Todo — Android APK 构建与同步打包脚本 (Capacitor + Gradle)
echo   与 Windows 桌面端共享同一 Google Drive appDataFolder (quietdesk-sync-v2.json)
echo ============================================================================
echo.

echo [1/4] 正在构建前端 Web 资源 (npm run build)...
call npm run build
if %errorlevel% neq 0 (
  echo [错误] Web 构建失败。
  pause
  exit /b 1
)

echo.
echo [2/4] 正在同步资源至 Capacitor Android 工程...
if not exist "android" (
  call npx --yes @capacitor/cli add android
)
call npx --yes @capacitor/cli sync android

echo.
echo [3/4] 正在使用 Gradle 编译 Android Debug/Release APK...
if exist "android\gradlew.bat" (
  pushd android
  call gradlew.bat assembleDebug
  popd
  echo.
  echo [4/4] APK 构建成功！
  echo 输出路径: android\app\build\outputs\apk\debug\app-debug.apk
) else (
  echo [提示] 已生成 Capacitor Android 工程，请在 Android Studio 中打开 .\android 目录或配置 ANDROID_HOME 后执行 gradlew assembleDebug。
)
pause
