@echo off
cd /d "%~dp0"
where node >nul 2>&1 || goto install
where git >nul 2>&1 || goto install
where gh >nul 2>&1 || goto install
node publish.js
pause
exit /b
:install
echo Installing the tools this needs...
where node >nul 2>&1 || winget install -e --id OpenJS.NodeJS.LTS
where git >nul 2>&1 || winget install -e --id Git.Git
where gh >nul 2>&1 || winget install -e --id GitHub.cli
echo.
echo Close this window and double-click Publish.bat again.
pause
