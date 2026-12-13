@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 22.12 or newer from https://nodejs.org/ and then try again.
  pause
  exit /b 1
)
if not exist node_modules\.bin\vite.cmd (
  call npm ci || goto failed
)
if not exist dist\index.html (
  call npm run build || goto failed
)
node scripts\open-local.mjs
if errorlevel 1 goto failed
exit /b 0

:failed
echo QuietDesk could not start. Check the error above.
pause
exit /b 1
