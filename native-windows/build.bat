@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"
title OptiShade - Building Real D3D11 Engine

:: Usage: build.bat [/clean] [/pause]
::   /clean  wipe the CMake cache and build folder before configuring
::   /pause  pause at the end / on errors (for double-click runs)
set "CLEAN=0"
set "PAUSE_AT_END=0"
if /i "%~1"=="/clean" set "CLEAN=1"
if /i "%~2"=="/clean" set "CLEAN=1"
if /i "%~1"=="/pause" set "PAUSE_AT_END=1"
if /i "%~2"=="/pause" set "PAUSE_AT_END=1"

echo ==============================================================================
echo        BUILDING REAL DIRECT3D 11 DESKTOP VISUAL ENHANCEMENT ENGINE
echo ==============================================================================

set "PF86=%ProgramFiles(x86)%"
set "VSWHERE=%PF86%\Microsoft Visual Studio\Installer\vswhere.exe"
set "CMAKE_CMD="

where cmake >nul 2>&1
if %ERRORLEVEL% equ 0 set "CMAKE_CMD=cmake"

if not defined CMAKE_CMD if exist "%ProgramFiles%\CMake\bin\cmake.exe" set "CMAKE_CMD=%ProgramFiles%\CMake\bin\cmake.exe"
if not defined CMAKE_CMD if exist "%PF86%\CMake\bin\cmake.exe" set "CMAKE_CMD=%PF86%\CMake\bin\cmake.exe"

if not defined CMAKE_CMD (
    echo [ERROR] CMake not found. Install it with: winget install Kitware.CMake
    if "%PAUSE_AT_END%"=="1" pause
    exit /b 1
)

echo [OK] Using CMake: !CMAKE_CMD!

:: Pick the generator EXPLICITLY from the newest Visual Studio that is
:: actually installed. The old script passed -A x64 with no -G, which only
:: works for Visual Studio generators and breaks on any other default.
set "VSGEN="
if exist "%VSWHERE%" (
    for /f "delims=" %%V in ('"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property catalog_productLineVersion 2^>nul') do (
        if "%%V"=="18" set "VSGEN=Visual Studio 18 2026"
        if "%%V"=="2022" set "VSGEN=Visual Studio 17 2022"
        if "%%V"=="2019" set "VSGEN=Visual Studio 16 2019"
        if "%%V"=="2017" set "VSGEN=TOO_OLD"
    )
)
if "!VSGEN!"=="TOO_OLD" (
    echo [ERROR] Visual Studio 2017 is too old for this engine - it needs C++20.
    echo         Install Visual Studio 2022 ^(free Community edition^) with the
    echo         "Desktop development with C++" workload, then run this file again.
    if "%PAUSE_AT_END%"=="1" pause
    exit /b 1
)
if not defined VSGEN (
    echo [WARN] Could not detect an installed Visual Studio version; assuming Visual Studio 17 2022.
    set "VSGEN=Visual Studio 17 2022"
)
echo [OK] Using generator: !VSGEN!

if not exist build mkdir build
cd build

:: Only wipe the CMake cache on an explicit /clean. The old script deleted
:: CMakeCache.txt and CMakeFiles on EVERY run, forcing a full reconfigure
:: (and a full rebuild) even when nothing changed.
if "%CLEAN%"=="1" (
    echo.
    echo Cleaning the build cache ^(requested with /clean^)...
    del /f /q CMakeCache.txt >nul 2>&1
    rmdir /s /q CMakeFiles >nul 2>&1
)

echo.
echo Configuring with !VSGEN! ^(x64^)...
"!CMAKE_CMD!" -G "!VSGEN!" -A x64 ..

if %ERRORLEVEL% neq 0 (
    echo.
    echo [ERROR] Configuration failed.
    echo Make sure "Desktop development with C++" is installed in Visual Studio Installer.
    cd ..
    if "%PAUSE_AT_END%"=="1" pause
    exit /b 1
)

echo.
echo Building Release version (this can take a few minutes)...
"!CMAKE_CMD!" --build . --config Release --parallel

if %ERRORLEVEL% neq 0 (
    echo.
    echo [ERROR] Compilation failed. Look at the messages above.
    cd ..
    if "%PAUSE_AT_END%"=="1" pause
    exit /b 1
)

if exist "Release\DesktopVisualEnhanceOverlay.exe" (
    :: Copy the exe to native-windows/ WITH its shaders folder, next to the
    :: build output. The old script also copied both to the repo root, which
    :: recreated the stale root shaders\ tree that had drifted from the real
    :: shaders and silently changed behaviour when copied over them — the
    :: root copies are gone on purpose, do not add them back.
    copy /y "Release\DesktopVisualEnhanceOverlay.exe" "..\DesktopVisualEnhanceOverlay.exe" >nul
    if exist "Release\shaders" (
        xcopy /y /e /i "Release\shaders" "..\shaders" >nul
    )
    echo.
    echo ==============================================================================
    echo [SUCCESS] Real Direct3D 11 engine built successfully!
    echo   Engine: native-windows\build\Release\DesktopVisualEnhanceOverlay.exe
    echo   Copy:   native-windows\DesktopVisualEnhanceOverlay.exe ^(with shaders\^)
    echo ==============================================================================
) else (
    echo.
    echo [ERROR] Build finished but the .exe was not found.
    cd ..
    if "%PAUSE_AT_END%"=="1" pause
    exit /b 1
)

cd ..
if "%PAUSE_AT_END%"=="1" pause
exit /b 0
