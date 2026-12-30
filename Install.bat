@echo off
cd /d "%~dp0"
set "NODE=node"
where node >nul 2>nul && goto run
set "NODE=%ProgramFiles%\nodejs\node.exe"
if exist "%NODE%" goto run
echo Installing Node.js, which Bleaktify needs...
winget install -e --id OpenJS.NodeJS.LTS
if exist "%NODE%" goto run
echo Please install Node.js from https://nodejs.org and then run this again.
pause
exit /b 1
:run
echo Keep this window open while you use the installer.
"%NODE%" installer\server.js
if errorlevel 1 pause
