@echo off
:: =============================================================================
:: OptiShade — clean the project folder for a clean GitHub commit
::
:: Keeps: source, README.md, configs, scripts, shaders, native-windows/src
:: Removes: node_modules, build outputs, logs, locks, IDE junk, old stubs
::
:: After this runs:  npm install   then   native-windows\build.bat
:: =============================================================================
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"
title OptiShade — Clean for GitHub

echo.
echo  =============================================================================
echo   OptiShade — Clean for GitHub
echo  =============================================================================
echo.
echo  This will DELETE local build/cache files so the folder is ready to push.
echo  README.md and all source code are kept.
echo.
echo  Will remove:
echo    - node_modules\
echo    - native-windows\build\
echo    - logs, locks, temp control files
echo    - old root stubs (OptiShade.exe, root DesktopVisualEnhanceOverlay.exe)
echo    - obsolete launchers / patch notes (optional set below)
echo.
set /p CONFIRM="Type YES to continue: "
if /i not "%CONFIRM%"=="YES" (
  echo Cancelled.
  exit /b 0
)
echo.

:: -----------------------------------------------------------------------------
:: 1) Stop anything that might lock files
:: -----------------------------------------------------------------------------
echo [1/6] Stopping running OptiShade / overlay processes...
taskkill /F /IM DesktopVisualEnhanceOverlay.exe >nul 2>&1
taskkill /F /IM electron.exe >nul 2>&1
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }" >nul 2>&1
timeout /t 1 /nobreak >nul
echo       Done.

:: -----------------------------------------------------------------------------
:: 2) Dependencies & package manager junk
:: -----------------------------------------------------------------------------
echo [2/6] Removing node_modules and package-manager junk...
if exist "node_modules\" rd /s /q "node_modules" 2>nul
if exist "bun.lock" del /f /q "bun.lock" 2>nul
if exist "bun.lockb" del /f /q "bun.lockb" 2>nul
:: Keep package-lock.json — better for reproducible GitHub installs.
:: Uncomment the next line if you prefer NOT to commit the lockfile:
:: if exist "package-lock.json" del /f /q "package-lock.json" 2>nul
echo       Done.

:: -----------------------------------------------------------------------------
:: 3) Native build outputs (rebuilt with native-windows\build.bat)
:: -----------------------------------------------------------------------------
echo [3/6] Removing native build folders and root engine stubs...
if exist "native-windows\build\" rd /s /q "native-windows\build" 2>nul
if exist "native-windows\out\" rd /s /q "native-windows\out" 2>nul
if exist "build\" rd /s /q "build" 2>nul
if exist "engine\" rd /s /q "engine" 2>nul
if exist "DesktopVisualEnhanceOverlay.exe" del /f /q "DesktopVisualEnhanceOverlay.exe" 2>nul
if exist "OptiShade.exe" del /f /q "OptiShade.exe" 2>nul
echo       Done.

:: -----------------------------------------------------------------------------
:: 4) Logs, caches, local control channel leftovers
:: -----------------------------------------------------------------------------
echo [4/6] Removing logs, caches, and local runtime files...
if exist "localhost_server.log" del /f /q "localhost_server.log" 2>nul
if exist "*.log" del /f /q "*.log" 2>nul
if exist ".vite\" rd /s /q ".vite" 2>nul
if exist "dist\" rd /s /q "dist" 2>nul
if exist ".cache\" rd /s /q ".cache" 2>nul
if exist "tmp\" rd /s /q "tmp" 2>nul
if exist "temp\" rd /s /q "temp" 2>nul
:: LocalAppData control files are outside this folder; leave them alone.
echo       Done.

:: -----------------------------------------------------------------------------
:: 5) IDE / OS junk
:: -----------------------------------------------------------------------------
echo [5/6] Removing IDE and OS junk...
if exist ".vs\" rd /s /q ".vs" 2>nul
if exist ".idea\" rd /s /q ".idea" 2>nul
if exist "*.user" del /f /q "*.user" 2>nul
if exist "*.suo" del /f /q "*.suo" 2>nul
if exist "Thumbs.db" del /f /q "Thumbs.db" 2>nul
if exist "Desktop.ini" del /f /q "Desktop.ini" 2>nul
:: Remove nested Thumbs.db
for /r %%f in (Thumbs.db) do del /f /q "%%f" 2>nul
echo       Done.

:: -----------------------------------------------------------------------------
:: 6) Obsolete docs / launchers (README.md is NEVER deleted)
:: -----------------------------------------------------------------------------
echo [6/6] Removing obsolete patch notes and duplicate launchers...
if exist "README_PATCH.md" del /f /q "README_PATCH.md" 2>nul
if exist "README_PATCH_CLICKTHROUGH.md" del /f /q "README_PATCH_CLICKTHROUGH.md" 2>nul
if exist "README_WINDOWS.txt" del /f /q "README_WINDOWS.txt" 2>nul
if exist "Launch_OptiShade.bat" del /f /q "Launch_OptiShade.bat" 2>nul
if exist "metadata.json" del /f /q "metadata.json" 2>nul
if exist "serve_localhost.ps1" del /f /q "serve_localhost.ps1" 2>nul
:: Keep: README.md, Start OptiShade.bat/vbs, run_localhost.bat, overlay.bat,
::        Rebuild_And_Start_OptiShade.bat, custom_profile.json, .env.example
echo       Done.

:: -----------------------------------------------------------------------------
:: Ensure .gitignore exists and covers common junk
:: -----------------------------------------------------------------------------
if not exist ".gitignore" (
  echo Creating .gitignore...
  (
    echo # Dependencies
    echo node_modules/
    echo bun.lock
    echo bun.lockb
    echo.
    echo # Build outputs
    echo native-windows/build/
    echo native-windows/out/
    echo build/
    echo dist/
    echo engine/
    echo *.exe
    echo !**/placeholder
    echo.
    echo # Logs ^& caches
    echo *.log
    echo .vite/
    echo .cache/
    echo tmp/
    echo temp/
    echo.
    echo # IDE / OS
    echo .vs/
    echo .idea/
    echo *.user
    echo *.suo
    echo Thumbs.db
    echo Desktop.ini
    echo.
    echo # Local env
    echo .env
    echo .env.local
  ) > ".gitignore"
)

echo.
echo  =============================================================================
echo   CLEAN COMPLETE — folder is ready for GitHub
echo  =============================================================================
echo.
echo  Kept:
echo    README.md, source (src, native-windows\src, shaders^), configs, launchers
echo.
echo  Before pushing, typically:
echo    git add -A
echo    git status
echo    git commit -m "Clean tree for release"
echo    git push
echo.
echo  After clone, users run:
echo    npm install
echo    native-windows\build.bat
echo    Start OptiShade.vbs
echo.
pause
exit /b 0
