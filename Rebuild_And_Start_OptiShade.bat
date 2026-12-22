@echo off
:: ============================================================================
::  OptiShade - one-click Rebuild + Start  (also sets up a brand-new computer)
::
::  What it does, in order:
::    1. Closes the old overlay, the OptiShade app and the old web server
::    2. Installs anything that is missing: Node.js, CMake, C++ Build Tools
::    3. Installs the npm packages (Electron, Vite, React, ...)
::    4. Rebuilds the Direct3D 11 engine         (native-windows\build.bat)
::    5. Starts the web server in its own window (run_localhost.bat)
::    6. Starts the OptiShade app in THIS window (npm start)
::
::  HOW TO USE
::    - Put this file INSIDE the OptiShade folder (next to package.json).
::    - Double-click it. Use a normal window, NOT "Run as administrator".
::    - Optional: run it as   Rebuild_And_Start_OptiShade.bat /nobuild
::      to skip the engine rebuild when you only want to start the app.
:: ============================================================================
setlocal EnableExtensions DisableDelayedExpansion
title OptiShade - Rebuild and Start

set "SKIP_BUILD=0"
if /i "%~1"=="/nobuild" set "SKIP_BUILD=1"

:: ---- find the OptiShade folder (the folder this file is in) ----
set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
if not exist "%ROOT%\package.json" if exist "%USERPROFILE%\Downloads\OptiShade\package.json" set "ROOT=%USERPROFILE%\Downloads\OptiShade"
if not exist "%ROOT%\package.json" goto err_project
if not exist "%ROOT%\native-windows\build.bat" goto err_project
cd /d "%ROOT%"
set "OS_ROOT=%ROOT%"
set "ENGINE=native-windows\build\Release\DesktopVisualEnhanceOverlay.exe"

:: Tools installed during this run are not on PATH yet, so add their usual folders
set "PATH=%PATH%;%ProgramFiles%\nodejs;%ProgramFiles%\CMake\bin"

echo ==============================================================================
echo   OPTISHADE - REBUILD AND START
echo ==============================================================================
echo   Folder: %ROOT%
echo.
net session >nul 2>&1
if not errorlevel 1 echo   [WARN] This window is running as Administrator. OptiShade should be started from a normal window. Close this and double-click the file normally.

:: ============================================================================
:: [1/6] Close the old overlay
:: ============================================================================
echo.
echo [1/6] Closing the old overlay, the OptiShade app and the old web server...
:: Only THIS project's Electron is closed - other Electron apps are left alone
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-Process -Name electron -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($env:OS_ROOT + '\node_modules\', [System.StringComparison]::OrdinalIgnoreCase) } | Stop-Process -Force -ErrorAction SilentlyContinue" >nul 2>&1
taskkill /F /IM DesktopVisualEnhanceOverlay.exe >nul 2>&1
taskkill /F /FI "WINDOWTITLE eq OptiShade GPU Visual Overlay*" /IM cmd.exe >nul 2>&1
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }" >nul 2>&1
timeout /t 2 /nobreak >nul 2>&1
echo       Done.

:: ============================================================================
:: [2/6] Make sure the tools are installed (matters on a new computer)
:: ============================================================================
echo.
echo [2/6] Checking the tools OptiShade needs ^(Node.js, CMake, C++ build tools^)...

call :check_node
if errorlevel 1 call :install_node
call :check_node
if errorlevel 1 goto err_node
for /f "delims=" %%V in ('node -v') do echo       [OK] Node.js %%V

call :check_cmake
if errorlevel 1 call :install_cmake
call :check_cmake
if errorlevel 1 goto err_cmake
echo       [OK] CMake

call :check_vs
if errorlevel 1 call :install_vs
call :check_vs
if errorlevel 1 goto vs_unconfirmed
echo       [OK] Visual Studio C++ build tools
goto vs_done
:vs_unconfirmed
echo       [WARN] Could not confirm the Visual Studio C++ build tools. The build step will show if they are really missing.
:vs_done

:: ============================================================================
:: [3/6] npm packages
:: ============================================================================
echo.
echo [3/6] Checking the npm packages ^(Electron, Vite, React, ...^)...

:: package.json is the single source of truth for dependency versions. If it
:: has lost its dependency list, fail loudly instead of silently rewriting it
:: with hardcoded versions that drift out of date (the old snippet did
:: exactly that, pinning stale versions over the real ones).
node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('package.json','utf8'));const missing=[];for(const sec of ['dependencies','devDependencies']){if(!p[sec]||Object.keys(p[sec]).length===0)missing.push(sec);}if(missing.length){console.error('      package.json is missing its '+missing.join(' and ')+' list - fix package.json instead of guessing versions.');process.exit(1);}"
if errorlevel 1 goto err_npm

set "NEED_NPM=0"
if not exist "node_modules\electron\dist\electron.exe" set "NEED_NPM=1"
if not exist "node_modules\vite\package.json" set "NEED_NPM=1"
if not exist "node_modules\react\package.json" set "NEED_NPM=1"
if not exist "node_modules\react-dom\package.json" set "NEED_NPM=1"
if not exist "node_modules\lucide-react\package.json" set "NEED_NPM=1"
if not exist "node_modules\jszip\package.json" set "NEED_NPM=1"
if not exist "node_modules\tailwindcss\package.json" set "NEED_NPM=1"
if not exist "node_modules\@tailwindcss\vite\package.json" set "NEED_NPM=1"
if not exist "node_modules\@vitejs\plugin-react\package.json" set "NEED_NPM=1"
if "%NEED_NPM%"=="0" goto deps_ok

echo       Installing packages. The first time this downloads a few hundred MB - please wait...
call npm install --no-audit --no-fund
if errorlevel 1 goto err_npm
:: Electron downloads its program file as a separate step - make sure that worked
if not exist "node_modules\electron\dist\electron.exe" node "node_modules\electron\install.js"
if not exist "node_modules\electron\dist\electron.exe" goto err_npm
:deps_ok
echo       [OK] npm packages are ready.

:: ============================================================================
:: [4/6] Rebuild the engine
:: ============================================================================
echo.
echo [4/6] Rebuilding the Direct3D 11 engine...
if "%SKIP_BUILD%"=="1" if exist "%ENGINE%" goto build_skipped
echo       Starting from a clean build folder so the new engine is guaranteed to contain your latest code.
echo       This takes a few minutes. Wait for the [SUCCESS] message.
echo.
if exist "native-windows\build" rmdir /s /q "native-windows\build" >nul 2>&1
if exist "%ENGINE%" goto err_locked
call "native-windows\build.bat"
cd /d "%ROOT%"
title OptiShade - Rebuild and Start
if not exist "%ENGINE%" goto err_build
echo.
echo       [OK] Engine built: %ENGINE%
goto build_done
:build_skipped
echo       [SKIPPED] /nobuild was used and the engine already exists.
:build_done

:: ============================================================================
:: [5/6] Web server (own window - leave it open)
:: ============================================================================
echo.
echo [5/6] Starting the web server in its own window ^(leave that window open^)...
start "OptiShade Web Server" /D "%ROOT%" cmd /k "run_localhost.bat"
echo       Waiting for http://localhost:3000 to come up...
set /a WAITED=0
:wait_server
call :probe_server
if not errorlevel 1 goto server_up
set /a WAITED+=1
if %WAITED% GEQ 60 goto server_slow
timeout /t 1 /nobreak >nul 2>&1
goto wait_server
:server_up
echo       [OK] The web server is running.
goto start_app
:server_slow
echo       [WARN] Could not confirm the web server after 60 seconds. Starting OptiShade anyway.
echo              If the OptiShade window stays blank, look at the "OptiShade Web Server" window.
:start_app

:: ============================================================================
:: [6/6] Start the OptiShade app
:: ============================================================================
echo.
echo [6/6] Building the web UI and starting OptiShade ^(npm run build, then npm start^)...
echo       The app loads the production build from dist/; the build step makes sure it is current.
echo       The OptiShade window will appear in a moment. Keep THIS window open while you use it.
echo.
set "ELECTRON_RUN_AS_NODE="
call npm run build
if errorlevel 1 goto err_npm
call npm start
echo.
echo OptiShade was closed. The "OptiShade Web Server" window is still open - close it when you are done.
pause
exit /b 0

:: ============================================================================
:: Error messages
:: ============================================================================
:err_project
echo.
echo [ERROR] Cannot find the OptiShade project folder.
echo         Put this file INSIDE the OptiShade folder ^(the one that contains
echo         package.json and the native-windows folder^) and run it again.
goto fail

:err_node
echo.
echo [ERROR] Node.js 22.12 or newer is needed but could not be set up automatically.
echo         Install the "LTS" version from https://nodejs.org then run this file again.
goto fail

:err_cmake
echo.
echo [ERROR] CMake is needed but could not be set up automatically.
echo         Install it from https://cmake.org/download/ ^(tick "Add CMake to the system PATH"^)
echo         or run:  winget install Kitware.CMake    then run this file again.
goto fail

:err_npm
echo.
echo [ERROR] The npm packages could not be installed. Check your internet connection
echo         and run this file again. The messages above say what went wrong.
goto fail

:err_locked
echo.
echo [ERROR] The old engine file could not be deleted - something is still using it.
echo         Close OptiShade, end "DesktopVisualEnhanceOverlay.exe" in Task Manager,
echo         then run this file again.
goto fail

:err_build
echo.
echo [ERROR] The engine did not build. Copy the messages above and send them to me.
echo         If Visual Studio Build Tools were just installed, restart the computer
echo         and run this file again.
goto fail

:fail
echo.
pause
exit /b 1

:: ============================================================================
:: Helper routines
:: ============================================================================
:: Is anything answering on http://localhost:3000 ?  Vite on Windows often listens
:: on IPv6 only, so this must NOT test 127.0.0.1 alone. curl and Invoke-WebRequest
:: both try IPv6 and IPv4 for "localhost".
:probe_server
where curl.exe >nul 2>&1
if errorlevel 1 goto probe_ps
curl.exe -s -o NUL --max-time 5 http://localhost:3000/ >nul 2>&1
exit /b %errorlevel%
:probe_ps
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { Invoke-WebRequest -Uri 'http://localhost:3000/' -UseBasicParsing -TimeoutSec 5 | Out-Null; exit 0 } catch { exit 1 }" >nul 2>&1
exit /b %errorlevel%

:check_node
where node >nul 2>&1
if errorlevel 1 exit /b 1
where npm >nul 2>&1
if errorlevel 1 exit /b 1
node -e "var v=process.versions.node.split('.').map(Number);process.exit((v[0]>22||(v[0]===22&&v[1]>=12))?0:1)" >nul 2>&1
exit /b %errorlevel%

:install_node
where winget >nul 2>&1
if errorlevel 1 exit /b 1
echo       Node.js 22.12 or newer was not found - installing Node.js LTS with winget...
winget install --id OpenJS.NodeJS.LTS -e --source winget --accept-package-agreements --accept-source-agreements
set "PATH=%ProgramFiles%\nodejs;%PATH%"
exit /b 0

:check_cmake
where cmake >nul 2>&1 && exit /b 0
if exist "%ProgramFiles%\CMake\bin\cmake.exe" exit /b 0
if exist "%ProgramFiles(x86)%\CMake\bin\cmake.exe" exit /b 0
exit /b 1

:install_cmake
where winget >nul 2>&1
if errorlevel 1 exit /b 1
echo       CMake was not found - installing it with winget...
winget install --id Kitware.CMake -e --source winget --accept-package-agreements --accept-source-agreements
set "PATH=%PATH%;%ProgramFiles%\CMake\bin"
exit /b 0

:check_vs
set "VSPATH="
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
if not exist "%VSWHERE%" exit /b 1
for /f "usebackq delims=" %%I in (`"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath 2^>nul`) do set "VSPATH=%%I"
if defined VSPATH exit /b 0
for /f "usebackq delims=" %%I in (`"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Workload.VCTools -property installationPath 2^>nul`) do set "VSPATH=%%I"
if defined VSPATH exit /b 0
exit /b 1

:install_vs
set "VSANY="
if exist "%VSWHERE%" for /f "usebackq delims=" %%I in (`"%VSWHERE%" -latest -products * -property installationPath 2^>nul`) do set "VSANY=%%I"
if defined VSANY goto install_vs_modify
where winget >nul 2>&1
if errorlevel 1 exit /b 1
echo       The Visual Studio C++ Build Tools were not found - installing them with winget.
echo       This is a big download ^(several GB^) and can take 10-30 minutes.
echo       Windows may ask for permission ^(UAC^) - click Yes.
winget install --id Microsoft.VisualStudio.BuildTools -e --source winget --accept-package-agreements --accept-source-agreements --override "--passive --wait --norestart --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
exit /b 0
:install_vs_modify
echo       Visual Studio is installed but without the C++ tools - adding them now.
echo       Windows may ask for permission ^(UAC^) - click Yes. This can take 10-30 minutes.
start "" /wait "%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\setup.exe" modify --installPath "%VSANY%" --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended --passive --norestart
exit /b 0
