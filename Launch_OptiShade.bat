@echo off
title OptiShade Launcher
cd /d "%~dp0"

start /b run_localhost.bat
timeout /t 3 /nobreak >nul

start msedge.exe --app="http://localhost:3000" ^
  --enable-usermedia-screen-capturing ^
  --auto-select-tab-capture-source-by-title="OptiShade" ^
  --hide-scrollbars ^
  --start-maximized

exit