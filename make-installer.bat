@echo off
setlocal
cd /d "%~dp0"
title Opti-Shade Installer Builder

echo ============================================================
echo   Opti-Shade - one-click installer builder
echo   This does every step for you. Just wait for DONE.
echo ============================================================
echo.

where node >nul 2>&1
if errorlevel 1 goto nonode
where npm >nul 2>&1
if errorlevel 1 goto nonode

echo [1/5] Installing tools...
call npm install
if errorlevel 1 goto fail

echo.
echo [2/5] Building the app page...
call npm run build
if errorlevel 1 goto fail

echo.
echo [3/5] Getting the engine ready...
if exist "engine\DesktopVisualEnhanceOverlay.exe" goto engineok
if exist "native-windows\build\Release\DesktopVisualEnhanceOverlay.exe" goto stagebuild
if exist "native-windows\DesktopVisualEnhanceOverlay.exe" goto stagenative
echo   Engine not built yet - building it now. This takes a few minutes...
pushd native-windows
call build.bat
popd
if exist "native-windows\build\Release\DesktopVisualEnhanceOverlay.exe" goto stagebuild
goto noengine

:stagebuild
if not exist engine mkdir engine
copy /y "native-windows\build\Release\DesktopVisualEnhanceOverlay.exe" engine\ >nul
if exist "native-windows\build\Release\shaders" xcopy /y /e /i "native-windows\build\Release\shaders" engine\shaders >nul
goto engineok

:stagenative
if not exist engine mkdir engine
copy /y "native-windows\DesktopVisualEnhanceOverlay.exe" engine\ >nul
if exist "native-windows\shaders" xcopy /y /e /i "native-windows\shaders" engine\shaders >nul
goto engineok

:engineok
echo   Engine ready.

echo.
echo [4/5] Packing the installer...
call npx electron-builder --win
if errorlevel 1 goto fail

echo.
echo [5/5] DONE
echo ============================================================
echo   Your installer is in the release folder - the file
echo   with Setup in the name.
echo   That one file is all a user needs. They double-click
echo   it and Opti-Shade installs like any normal app.
echo ============================================================
echo.
pause
exit /b 0

:nonode
echo [ERROR] Node.js was not found on this PC.
echo Install it from https://nodejs.org then run this file again.
echo.
pause
exit /b 1

:noengine
echo [ERROR] The engine still is not built.
echo Run native-windows\build.bat first, then run this file again.
echo.
pause
exit /b 1

:fail
echo.
echo [ERROR] Something above failed. Take a screenshot of this
echo window and send it to Monty.
echo.
pause
exit /b 1
