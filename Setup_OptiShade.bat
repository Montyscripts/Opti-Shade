@echo off
:: =============================================================================
:: OptiShade — first-time setup for a new PC (mostly automatic)
::
:: What it does:
::   1. Installs Node.js, CMake, and VS Build Tools via winget if missing
::   2. Runs npm install
::   3. Builds the native GPU engine
::   4. Offers to launch the app
::
:: Run this ONCE after cloning or unzipping. Needs internet + admin for installs.
:: =============================================================================
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"
title OptiShade Setup

echo.
echo  =============================================================================
echo   OptiShade — automatic setup
echo  =============================================================================
echo.
echo  This will install missing tools (Node, CMake, C++ Build Tools) if needed,
echo  then build OptiShade. You may see Windows install prompts — accept them.
echo.
echo  Time: about 5–20 minutes the first time (downloads).
echo  Later launches are instant via "Start OptiShade.vbs".
echo.
pause
echo.

:: --- winget present? ----------------------------------------------------------
where winget >nul 2>&1
if errorlevel 1 (
  echo [WARN] winget not found. Install "App Installer" from the Microsoft Store,
  echo        or install Node.js, CMake, and VS C++ tools manually, then re-run.
  echo.
)

:: --- Node.js ------------------------------------------------------------------
echo [1/4] Checking Node.js...
where node >nul 2>&1
if errorlevel 1 (
  echo       Not found — installing Node.js LTS via winget...
  winget install OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
  if errorlevel 1 (
    echo [ERROR] Could not install Node.js. Install from https://nodejs.org and re-run.
    pause
    exit /b 1
  )
  echo       Node installed. Refreshing PATH for this window...
  call :refresh_path
) else (
  for /f "tokens=*" %%v in ('node -v 2^>nul') do echo       Found %%v
)

where npm >nul 2>&1
if errorlevel 1 (
  echo [ERROR] npm still not on PATH. Close this window, open a NEW PowerShell,
  echo         cd to this folder, and run Setup_OptiShade.bat again.
  pause
  exit /b 1
)

:: --- CMake --------------------------------------------------------------------
echo [2/4] Checking CMake...
where cmake >nul 2>&1
if errorlevel 1 (
  echo       Not found — installing CMake via winget...
  winget install Kitware.CMake --accept-package-agreements --accept-source-agreements
  if errorlevel 1 (
    echo [ERROR] Could not install CMake. Install from https://cmake.org/download/
    pause
    exit /b 1
  )
  call :refresh_path
) else (
  for /f "tokens=*" %%v in ('cmake --version 2^>nul') do echo       %%v & goto cmake_ok
  :cmake_ok
)

:: --- VS C++ tools -------------------------------------------------------------
echo [3/4] Checking C++ build tools...
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
set "HAS_MSVC=0"
if exist "%VSWHERE%" (
  for /f "usebackq tokens=*" %%i in (`"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath 2^>nul`) do set "HAS_MSVC=1"
)
if "%HAS_MSVC%"=="0" (
  echo       Not found — installing Visual Studio Build Tools ^(C++^)...
  echo       This is a large download. Please wait.
  winget install Microsoft.VisualStudio.2022.BuildTools --accept-package-agreements --accept-source-agreements --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
  if errorlevel 1 (
    echo [WARN] Auto-install may have failed. Install "Build Tools for Visual Studio 2022"
    echo        from https://visualstudio.microsoft.com/downloads/ and check
    echo        "Desktop development with C++", then re-run this script.
    pause
  )
) else (
  echo       C++ tools found.
)

:: --- npm install --------------------------------------------------------------
echo [4/4] Installing app dependencies and building the engine...
if not exist "package.json" (
  echo [ERROR] package.json not found. Run this from the OptiShade folder.
  pause
  exit /b 1
)

echo       npm install...
call npm install --loglevel=error
if errorlevel 1 (
  echo [ERROR] npm install failed. Check your internet connection and try again.
  pause
  exit /b 1
)

if not exist "native-windows\build.bat" (
  echo [ERROR] native-windows\build.bat missing.
  pause
  exit /b 1
)

echo       Building native GPU engine...
pushd native-windows
call build.bat
set "BUILD_RC=!ERRORLEVEL!"
popd
if not exist "native-windows\build\Release\DesktopVisualEnhanceOverlay.exe" (
  echo [ERROR] Engine build did not produce DesktopVisualEnhanceOverlay.exe
  echo         Install Visual Studio C++ tools, then run native-windows\build.bat
  pause
  exit /b 1
)

echo.
echo  =============================================================================
echo   SETUP COMPLETE
echo  =============================================================================
echo.
echo  From now on, start OptiShade by double-clicking:
echo.
echo      Start OptiShade.vbs
echo.
set /p LAUNCH="Launch OptiShade now? (Y/N): "
if /i "%LAUNCH%"=="Y" (
  if exist "Start OptiShade.vbs" (
    start "" "Start OptiShade.vbs"
  ) else if exist "Start OptiShade.bat" (
    start "" "Start OptiShade.bat"
  ) else (
    start "" cmd /c "npm start"
  )
)
echo.
pause
exit /b 0

:refresh_path
:: Pull machine+user PATH into this cmd session so newly installed tools work
for /f "tokens=2*" %%A in ('reg query "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Environment" /v PATH 2^>nul') do set "MACHINE_PATH=%%B"
for /f "tokens=2*" %%A in ('reg query "HKCU\Environment" /v PATH 2^>nul') do set "USER_PATH=%%B"
set "PATH=%MACHINE_PATH%;%USER_PATH%"
exit /b 0
