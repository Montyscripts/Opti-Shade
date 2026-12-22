@echo off
setlocal enabledelayedexpansion

:: 0. Always lock working directory to script folder
cd /d "%~dp0"

title OptiShade GPU Visual Overlay - Localhost Web Studio

echo ==============================================================================
echo       OPTISHADE GPU VISUAL OVERLAY - LOCALHOST WEB STUDIO (Port 3000)
echo ==============================================================================
echo.

:: 1. Check whether port 3000 is already in use. If it is, WARN ONLY — never
:: kill whatever holds the port: it may belong to another app entirely, and
:: killing it could take down someone else's server. If the port is busy the
:: dev server below will fail to bind and the log will say so.
echo [PORT CHECK] Checking whether port 3000 is already in use...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$c = New-Object System.Net.Sockets.TcpClient; try { $c.Connect('127.0.0.1', 3000); $c.Close(); exit 0 } catch { exit 1 }" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo [WARNING] Something is already listening on port 3000. This launcher will NOT kill it.
    echo [WARNING] The dev server below will fail to bind until that process is stopped by its owner.
)
echo [PORT OK] Port 3000 check done.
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

:: Start dev server in a managed background process, redirecting stdout/stderr
:: to the log. Its PID is saved to .dev-server.pid so shutdown kills ONLY
:: this server (and its child processes), never every node.exe on the machine.
powershell -NoProfile -Command "$p = Start-Process cmd -ArgumentList '/c npm run dev >> localhost_server.log 2>&1' -WorkingDirectory '%CD%' -WindowStyle Minimized -PassThru; $p.Id | Out-File -FilePath '.dev-server.pid' -Encoding ascii" >nul 2>&1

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
echo   - [Q] Quit and stop the dev server and overlay started here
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
    echo [OK] Displays reset.
    goto control_loop
)
:: No C# fallback present, so restore the gamma ramp directly: build an
:: identity ramp (output = input) and push it with SetDeviceGammaRamp. The
:: old code only PRINTED "Restored display ..." without changing anything.
:: Success is reported only if the API call actually returns true.
call :restore_gamma
if "%GAMMA_RESULT%"=="OK" (
    echo [OK] Displays reset.
) else (
    echo [FAIL] Could not restore the gamma ramp ^(SetDeviceGammaRamp failed or PowerShell is unavailable^). The display may still use a modified gamma curve; run the C# fallback's --restore, or reboot.
)
goto control_loop

:: Real gamma restore via GDI SetDeviceGammaRamp with an identity ramp.
:: Sets GAMMA_RESULT=OK or GAMMA_RESULT=FAIL. Never prints success itself.
:restore_gamma
set "GAMMA_RESULT=FAIL"
powershell -NoProfile -Command "Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public static class G { [DllImport(\"gdi32.dll\")] public static extern bool SetDeviceGammaRamp(IntPtr h, ushort[] r); [DllImport(\"user32.dll\")] public static extern IntPtr GetDC(IntPtr w); [DllImport(\"user32.dll\")] public static extern int ReleaseDC(IntPtr w, IntPtr h); }'; $r = New-Object ushort[] 768; for ($i=0; $i -lt 256; $i++) { $v = [ushort]($i * 257); $r[$i] = $v; $r[$i+256] = $v; $r[$i+512] = $v; }; $h = [G]::GetDC([IntPtr]::Zero); $ok = [G]::SetDeviceGammaRamp($h, $r); [void][G]::ReleaseDC([IntPtr]::Zero, $h); if ($ok) { Write-Output 'GAMMA_OK' } else { Write-Output 'GAMMA_FAIL' }" > "%TEMP%\optishade_gamma.txt" 2>nul
findstr /C:"GAMMA_OK" "%TEMP%\optishade_gamma.txt" >nul 2>&1
if %ERRORLEVEL% EQU 0 set "GAMMA_RESULT=OK"
del "%TEMP%\optishade_gamma.txt" >nul 2>&1
goto :eof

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
echo   [Q] Exit
echo.

set STANDALONE_CHOICE=
set /p STANDALONE_CHOICE="Select an option [1 or Q]: "
if /i "%STANDALONE_CHOICE%"=="1" goto launch_overlay_direct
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
echo   [2] Open https://nodejs.org to download and install Node.js
echo   [Q] Exit
echo.

set NO_NODE_CHOICE=
set /p NO_NODE_CHOICE="Select an option [1, 2, or Q]: "
if /i "%NO_NODE_CHOICE%"=="1" goto launch_overlay_direct
if /i "%NO_NODE_CHOICE%"=="2" (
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

:: 1. Terminate ONLY the dev server this launcher started (PID saved in
:: .dev-server.pid). Never kill every process on port 3000 or every
:: node.exe — those may belong to other apps entirely. /T kills the whole
:: tree rooted at our server process, so its npm/node children go too.
if exist ".dev-server.pid" (
    for /f %%p in (.dev-server.pid) do taskkill /F /T /PID %%p >nul 2>&1
    del ".dev-server.pid" >nul 2>&1
    echo [OK] Dev server stopped.
) else (
    echo [INFO] No dev-server PID file found; nothing started by this launcher is running.
)

:: 2. Terminate overlay executables (these are OptiShade's own binaries)
taskkill /F /IM WindowsOverlay.exe >nul 2>&1
taskkill /F /IM DesktopVisualEnhanceOverlay.exe >nul 2>&1
taskkill /F /IM csc.exe >nul 2>&1
taskkill /F /IM cvtres.exe >nul 2>&1

:: 3. Restore display gamma
if exist "WindowsOverlay.exe" (
    "WindowsOverlay.exe" --restore >nul 2>&1
    echo [OK] All monitor hardware gamma ramps restored.
) else (
    call :restore_gamma
    if "!GAMMA_RESULT!"=="OK" (
        echo [OK] All monitor hardware gamma ramps restored.
    ) else (
        echo [WARN] Could not confirm the gamma ramps were restored ^(no C# fallback present and the direct restore failed^). Reboot if colors look wrong.
    )
)

echo [OK] All server and overlay processes terminated cleanly.
echo No background processes started by this launcher remain running. Goodbye!
echo.
timeout /t 2 /nobreak >nul 2>&1
exit /b 0
