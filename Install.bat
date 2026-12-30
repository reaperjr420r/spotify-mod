@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is required. Get the LTS from https://nodejs.org then run this again. & pause & exit /b 1)
if not exist node_modules\adm-zip (call npm install --omit=dev --no-audit --no-fund || (pause & exit /b 1))
echo Keep this window open while you use the installer.
node installer\server.js
if errorlevel 1 pause
