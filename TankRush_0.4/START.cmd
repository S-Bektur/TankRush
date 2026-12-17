@echo off
setlocal
cd /d "%~dp0"
set "NODE_EXE=node.exe"
where.exe node.exe >nul 2>&1
if errorlevel 1 set "NODE_EXE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
"%NODE_EXE%" -e "process.exit(Number(process.versions.node.split('.')[0]) < 22 ? 1 : 0)" >nul 2>&1
if errorlevel 1 (
  echo Tank Rush needs Node.js 22.14 or newer. Install Node.js 24 LTS from https://nodejs.org and run START.cmd again.
  pause
  exit /b 1
)
"%NODE_EXE%" scripts\launch.mjs
if errorlevel 1 pause
