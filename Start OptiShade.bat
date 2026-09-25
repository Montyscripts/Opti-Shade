@echo off
:: =============================================================================
:: OptiShade — one-click launcher
::
:: Double-click this file (or the companion "Start OptiShade.vbs" for no console).
:: It will:
::   1. Install npm deps if needed
::   2. Build the native D3D11 engine if the .exe is missing
::   3. Start the Vite studio on http://localhost:3000
::   4. Open the Electron control panel (the real app)
::   5. When you close the app, stop the studio + any overlay engines
:: =============================================================================
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"
title OptiShade

:: --- Quiet mode: pass /silent to hide most progress text ----------------------
set "SILENT=0"
if /i "%~1"=="/silent" set "SILENT=1"
if /i "%~1"=="/q" set "SILENT=1"

if "%SILENT%"=="0" (
  echo.
  echo  OptiShade is starting...
  echo.
)

:: --- Prerequisites ------------------------------------------------------------
where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js is not installed or not on PATH.
  echo         Download it from https://nodejs.org and try again.
  pause
  exit /b 1
)
where npm >nul 2>&1
if errorlevel 1 (
  echo [ERROR] npm was not found. Reinstall Node.js with npm included.
  pause
  exit /b 1
)

if not exist "package.json" (
  echo [ERROR] package.json not found. Put this launcher in the OptiShade folder.
  pause
  exit /b 1
)

if not exist "main.cjs" (
  echo [ERROR] main.cjs not found. Put this launcher in the OptiShade folder.
  pause
  exit /b 1
)

:: --- Dependencies -------------------------------------------------------------
if not exist "node_modules\" (
  if "%SILENT%"=="0" echo [SETUP] Installing dependencies ^(first run only^)...
  call npm install --loglevel=error
  if errorlevel 1 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
  )
)

:: --- Native engine (optional but required for real-screen enhance) ------------
set "ENGINE=native-windows\build\Release\DesktopVisualEnhanceOverlay.exe"
if not exist "%ENGINE%" (
  if exist "native-windows\build.bat" (
    if "%SILENT%"=="0" echo [SETUP] Building native GPU engine ^(first run only^)...
    pushd native-windows
    call build.bat
    popd
  )
)
if not exist "%ENGINE%" (
  if "%SILENT%"=="0" (
    echo [WARN] Native engine not found. In-app preview will work;
    echo        "Enhance this screen" needs native-windows\build.bat first.
    echo.
  )
)

:: --- Free port 3000 if a previous studio is stuck -----------------------------
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }" >nul 2>&1
for /f "tokens=5" %%p in ('netstat -ano 2^>nul ^| findstr ":3000" ^| findstr "LISTENING"') do (
  taskkill /F /PID %%p >nul 2>&1
)

:: --- Stop any leftover overlay engines ----------------------------------------
taskkill /F /IM DesktopVisualEnhanceOverlay.exe >nul 2>&1

:: --- Start Vite studio in the background --------------------------------------
if "%SILENT%"=="0" echo [STUDIO] Starting local web studio on port 3000...
echo [START] OptiShade > "%TEMP%\optishade_studio.log"
start "OptiShadeStudio" /B cmd /c "npm run dev >> "%TEMP%\optishade_studio.log" 2>&1"

:: Wait until port 3000 accepts connections (up to 45s)
set "WAIT=0"
:wait_studio
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$c = New-Object System.Net.Sockets.TcpClient; try { $c.Connect('127.0.0.1', 3000); $c.Close(); exit 0 } catch { exit 1 }" >nul 2>&1
if not errorlevel 1 goto studio_ready
set /a WAIT+=1
if !WAIT! GEQ 45 (
  echo [ERROR] Web studio did not start on port 3000.
  echo         See log: %TEMP%\optishade_studio.log
  if exist "%TEMP%\optishade_studio.log" type "%TEMP%\optishade_studio.log"
  pause
  exit /b 1
)
timeout /t 1 /nobreak >nul
goto wait_studio

:studio_ready
if "%SILENT%"=="0" echo [STUDIO] Ready. Opening OptiShade...

:: --- Launch Electron (blocks until the user closes the app) -------------------
call npm start
set "APP_EXIT=%ERRORLEVEL%"

:: --- Cleanup when the app window is closed ------------------------------------
if "%SILENT%"=="0" echo.
if "%SILENT%"=="0" echo [EXIT] Closing studio and overlay engines...

taskkill /F /IM DesktopVisualEnhanceOverlay.exe >nul 2>&1

:: Kill whatever is still listening on 3000 (the Vite process tree)
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }" >nul 2>&1
for /f "tokens=5" %%p in ('netstat -ano 2^>nul ^| findstr ":3000" ^| findstr "LISTENING"') do (
  taskkill /F /PID %%p >nul 2>&1
)

:: Best-effort: stop node processes that were started for this studio
:: (avoid killing unrelated node apps — only if they hold port 3000, already done)

if "%SILENT%"=="0" echo [EXIT] Done.
exit /b %APP_EXIT%
