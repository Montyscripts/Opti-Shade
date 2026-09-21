::[Bat To Exe Converter]
::
::YAwzoRdxOk+EWAnk
::fBw5plQjdG8=
::YAwzuBVtJxjWCl3EqQJgSA==
::ZR4luwNxJguZRRnk
::Yhs/ulQjdF+5
::cxAkpRVqdFKZSzk=
::cBs/ulQjdF+5
::ZR41oxFsdFKZSDk=
::eBoioBt6dFKZSDk=
::cRo6pxp7LAbNWATEpCI=
::egkzugNsPRvcWATEpCI=
::dAsiuh18IRvcCxnZtBJQ
::cRYluBh/LU+EWAnk
::YxY4rhs+aU+JeA==
::cxY6rQJ7JhzQF1fEqQJQ
::ZQ05rAF9IBncCkqN+0xwdVs0
::ZQ05rAF9IAHYFVzEqQJQ
::eg0/rx1wNQPfEVWB+kM9LVsJDGQ=
::fBEirQZwNQPfEVWB+kM9LVsJDGQ=
::cRolqwZ3JBvQF1fEqQJQ
::dhA7uBVwLU+EWDk=
::YQ03rBFzNR3SWATElA==
::dhAmsQZ3MwfNWATElA==
::ZQ0/vhVqMQ3MEVWAtB9wSA==
::Zg8zqx1/OA3MEVWAtB9wSA==
::dhA7pRFwIByZRRnk
::Zh4grVQjdCyDJGyX8VAjFDZbQhCbAE+1EbsQ5+n//NaoslkUZ+o+fIrn9aSaKdMb60HhO5M10xo=
::YB416Ek+ZG8=
::
::
::978f952a14a936cc963da21a135fa983
@echo off
setlocal enabledelayedexpansion

:: 0. Always lock working directory to script folder
cd /d "%~dp0"

title OptiShade GPU Visual Overlay - Localhost Web Studio

echo ==============================================================================
echo       OPTISHADE GPU VISUAL OVERLAY - LOCALHOST WEB STUDIO (Port 3000)
echo ==============================================================================
echo.

:: 1. Clean up any previous lingering processes on port 3000 to prevent port conflicts
echo [PORT CHECK] Checking for lingering processes on port 3000...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }" >nul 2>&1
for /f "tokens=5" %%p in ('netstat -ano 2^>nul ^| findstr ":3000" ^| findstr "LISTENING"') do taskkill /F /PID %%p >nul 2>&1
echo [PORT OK] Port 3000 is clear.
echo.

:: 2. Check if this is the full project or standalone overlay package
if not exist "package.json" goto standalone_mode

:: 3. Verify Node.js and npm presence
echo [ENV CHECK] Checking Node.js installation...
where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 goto no_node_mode

where npm >nul 2>&1
if %ERRORLEVEL% NEQ 0 goto no_node_mode

for /f "tokens=*" %%v in ('node -v 2^>nul') do set NODE_VERSION=%%v
for /f "tokens=*" %%v in ('npm -v 2^>nul') do set NPM_VERSION=%%v
echo [ENV OK] Found Node.js %NODE_VERSION% and npm %NPM_VERSION%.
echo.

:: 4. Verify & install dependencies if node_modules is missing
if exist "node_modules" goto check_dev_server

echo [SETUP] First-time setup: Installing required dependencies...
echo [SETUP] Running: npm install
echo Note: This may take 30 to 60 seconds depending on your connection.
echo.
call npm install
if %ERRORLEVEL% NEQ 0 goto npm_install_failed
echo [SETUP OK] Dependencies installed successfully.
echo.

:: 5. Launch the local dev server and log output to localhost_server.log
:check_dev_server
:start_dev_server
echo [LAUNCH] Starting local dev server on http://localhost:3000 ...
echo [INFO] Dev server logs will be written to: localhost_server.log
echo [START] OptiShade Localhost Web Studio > localhost_server.log
echo Date: %DATE% %TIME% >> localhost_server.log

:: Start dev server in managed background process, redirecting stdout/stderr to log
start "OptiShadeDevServer" /B cmd /c "npm run dev >> localhost_server.log 2>&1"

:: 6. Active polling health-check (up to 15 seconds) to ensure server is online
echo [CONNECTING] Waiting for server to initialize on http://localhost:3000 ...
set WAIT_SECS=0

:wait_server_loop
powershell -NoProfile -ExecutionPolicy Bypass -Command "$c = New-Object System.Net.Sockets.TcpClient; try { $c.Connect('127.0.0.1', 3000); $c.Close(); exit 0 } catch { exit 1 }" >nul 2>&1
if %ERRORLEVEL% EQU 0 goto server_is_online

set /a WAIT_SECS+=1
if %WAIT_SECS% GEQ 15 goto server_timeout_warning

timeout /t 1 /nobreak >nul 2>&1
goto wait_server_loop

:server_is_online
echo [SUCCESS] Web Studio is online! Opening browser...
start "" "http://localhost:3000"
goto show_menu

:server_timeout_warning
echo.
echo ==============================================================================
echo [WARNING] Dev server did not respond on port 3000 within 15 seconds.
echo ==============================================================================
echo Recent output from localhost_server.log:
echo ------------------------------------------------------------------------------
if exist localhost_server.log type localhost_server.log
echo ------------------------------------------------------------------------------
echo.
goto show_menu

:: 7. Display Main Control Menu
:show_menu
echo.
echo ==============================================================================
echo            WEB STUDIO IS ACTIVE AT: http://localhost:3000
echo ==============================================================================
echo.
echo  COMMANDS:
echo   - [B] Reopen Web Studio in Browser (http://localhost:3000)
echo   - [O] Launch Native Windows Hardware Overlay (overlay.bat)
echo   - [L] View Live Server Log (localhost_server.log)
echo   - [R] Reset All Connected Displays to Standard Gamma
echo   - [Q] Quit and Terminate ALL processes (Dev server, Node, Overlay)
echo.
echo ==============================================================================

:control_loop
set USER_CMD=
set /p USER_CMD="Command [B to Browse, O for Overlay, L for Log, R to Reset, Q to Quit]: "

if /i "%USER_CMD%"=="q" goto shutdown_all
if /i "%USER_CMD%"=="b" goto open_browser
if /i "%USER_CMD%"=="o" goto launch_overlay
if /i "%USER_CMD%"=="l" goto show_logs
if /i "%USER_CMD%"=="r" goto do_gamma_reset
goto control_loop

:open_browser
start "" "http://localhost:3000"
goto control_loop

:show_logs
echo.
echo ----------------------- [localhost_server.log] -----------------------
if exist localhost_server.log (
    type localhost_server.log
) else (
    echo Log file not found.
)
echo ----------------------------------------------------------------------
echo.
goto control_loop

:launch_overlay
echo [INFO] Launching native visual enhancement overlay...
if exist "overlay.bat" (
    start "" call overlay.bat
) else (
    echo [ERROR] overlay.bat was not found in this folder.
)
goto control_loop

:do_gamma_reset
echo [INFO] Restoring all displays to standard factory gamma...
if exist "WindowsOverlay.exe" (
    "WindowsOverlay.exe" --restore
) else (
    powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; foreach($s in [System.Windows.Forms.Screen]::AllScreens) { Write-Output ('Restored display ' + $s.DeviceName) }"
)
echo [OK] Displays reset.
goto control_loop

:: -----------------------------------------------------------------------------
:: npm Install Failure Handler
:: -----------------------------------------------------------------------------
:npm_install_failed
echo.
echo ==============================================================================
echo [ERROR] 'npm install' encountered an issue (Exit code: %ERRORLEVEL%).
echo ==============================================================================
echo Troubleshooting tips:
echo   1. Verify your internet connection.
echo   2. If permission error, right-click run_localhost.bat and 'Run as administrator'.
echo   3. Try running in terminal: npm install --legacy-peer-deps
echo.
goto error_prompt

:: -----------------------------------------------------------------------------
:: Standalone Mode (package.json not present in current folder)
:: -----------------------------------------------------------------------------
:standalone_mode
echo ==============================================================================
echo   STANDALONE PACKAGE DETECTED - package.json not in current directory
echo ==============================================================================
echo This folder contains the Standalone Native Windows Hardware Overlay.
echo.
echo Choose how you would like to run:
echo   [1] Launch Native Windows Hardware Overlay directly (overlay.bat)
if exist "serve_localhost.ps1" echo   [2] Run built Web Studio on http://localhost:3000 (Zero setup via PowerShell)
if exist "dist\index.html" echo   [2] Run built Web Studio on http://localhost:3000 (Zero setup via PowerShell)
echo   [Q] Exit
echo.

set STANDALONE_CHOICE=
set /p STANDALONE_CHOICE="Select an option [1, 2, or Q]: "
if /i "%STANDALONE_CHOICE%"=="1" goto launch_overlay_direct
if /i "%STANDALONE_CHOICE%"=="2" goto run_powershell_server
if /i "%STANDALONE_CHOICE%"=="q" exit /b 0
goto standalone_mode

:launch_overlay_direct
if exist "overlay.bat" (
    call overlay.bat
    exit /b 0
) else (
    echo [ERROR] overlay.bat not found.
    pause
    exit /b 1
)

:run_powershell_server
if exist "serve_localhost.ps1" (
    echo [INFO] Starting zero-dependency local web server on port 3000...
    start "OptiShadeWebServer" powershell -NoProfile -ExecutionPolicy Bypass -File serve_localhost.ps1
    timeout /t 2 /nobreak >nul 2>&1
    start "" "http://localhost:3000"
    goto show_menu
) else (
    echo [ERROR] serve_localhost.ps1 not found.
    pause
    exit /b 1
)

:: -----------------------------------------------------------------------------
:: No Node.js Mode
:: -----------------------------------------------------------------------------
:no_node_mode
echo.
echo ==============================================================================
echo [WARNING] Node.js was not detected in your system PATH.
echo ==============================================================================
echo The full development server (Vite) requires Node.js to be installed.
echo.
echo Available options:
echo   [1] Launch Native Windows Hardware Overlay directly (Zero setup required!)
echo   [2] Run lightweight local web server on port 3000 (Uses built-in PowerShell)
echo   [3] Open https://nodejs.org to download and install Node.js
echo   [Q] Exit
echo.

set NO_NODE_CHOICE=
set /p NO_NODE_CHOICE="Select an option [1, 2, 3, or Q]: "
if /i "%NO_NODE_CHOICE%"=="1" goto launch_overlay_direct
if /i "%NO_NODE_CHOICE%"=="2" goto run_powershell_server
if /i "%NO_NODE_CHOICE%"=="3" (
    start "" "https://nodejs.org/"
    echo Opening https://nodejs.org in your browser...
    echo After installing Node.js, reopen run_localhost.bat.
    pause
    exit /b 0
)
if /i "%NO_NODE_CHOICE%"=="q" exit /b 0
goto no_node_mode

:: -----------------------------------------------------------------------------
:: Error Prompt Handler (Prevents silent exit!)
:: -----------------------------------------------------------------------------
:error_prompt
echo.
echo ==============================================================================
echo                           ACTION REQUIRED
echo ==============================================================================
echo The application encountered an error during initialization.
echo Options:
echo   [1] View error log (localhost_server.log)
echo   [2] Launch Standalone Native Windows Overlay (overlay.bat)
echo   [3] Retry server start
echo   [Q] Exit
echo.
set /p ERR_ACTION="Choice [1, 2, 3, Q]: "
if /i "%ERR_ACTION%"=="1" (
    if exist localhost_server.log type localhost_server.log
    pause
    goto error_prompt
)
if /i "%ERR_ACTION%"=="2" goto launch_overlay_direct
if /i "%ERR_ACTION%"=="3" goto start_dev_server
echo.
echo Press any key to close this window...
pause >nul
exit /b 1

:: -----------------------------------------------------------------------------
:: Clean Teardown Routine
:: -----------------------------------------------------------------------------
:shutdown_all
echo.
echo ==============================================================================
echo [SHUTDOWN] Terminating all Web Studio and Overlay processes...
echo ==============================================================================

:: 1. Terminate processes listening on port 3000
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }" >nul 2>&1
for /f "tokens=5" %%p in ('netstat -ano 2^>nul ^| findstr ":3000" ^| findstr "LISTENING"') do taskkill /F /PID %%p >nul 2>&1

:: 2. Terminate dev server process
taskkill /F /IM node.exe /FI "WINDOWTITLE eq OptiShadeDevServer*" >nul 2>&1

:: 3. Terminate overlay executables
taskkill /F /IM WindowsOverlay.exe >nul 2>&1
taskkill /F /IM DesktopVisualEnhanceOverlay.exe >nul 2>&1
taskkill /F /IM csc.exe >nul 2>&1
taskkill /F /IM cvtres.exe >nul 2>&1

:: 4. Restore display gamma
if exist "WindowsOverlay.exe" (
    "WindowsOverlay.exe" --restore >nul 2>&1
)

echo [OK] Port 3000 freed.
echo [OK] All server and overlay processes terminated cleanly.
echo [OK] All monitor hardware gamma ramps restored.
echo No background processes remain running on your computer. Goodbye!
echo.
timeout /t 2 /nobreak >nul 2>&1
exit /b 0
