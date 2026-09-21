@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"
title OptiShade - Building Real D3D11 Engine

echo ==============================================================================
echo        BUILDING REAL DIRECT3D 11 DESKTOP VISUAL ENHANCEMENT ENGINE
echo ==============================================================================
echo.

set "PF86=%ProgramFiles(x86)%"
set "VSWHERE=%PF86%\Microsoft Visual Studio\Installer\vswhere.exe"
set "CMAKE_CMD="

where cmake >nul 2>&1
if %ERRORLEVEL% equ 0 set "CMAKE_CMD=cmake"

if not defined CMAKE_CMD if exist "%ProgramFiles%\CMake\bin\cmake.exe" set "CMAKE_CMD=%ProgramFiles%\CMake\bin\cmake.exe"
if not defined CMAKE_CMD if exist "%PF86%\CMake\bin\cmake.exe" set "CMAKE_CMD=%PF86%\CMake\bin\cmake.exe"

if not defined CMAKE_CMD (
    echo [ERROR] CMake not found. Install it with: winget install Kitware.CMake
    pause
    exit /b 1
)

echo [OK] Using CMake: !CMAKE_CMD!

if not exist build mkdir build
cd build

echo.
echo Cleaning any old cache...
del /f /q CMakeCache.txt >nul 2>&1
rmdir /s /q CMakeFiles >nul 2>&1

echo.
echo Configuring with the newest Visual Studio that is installed...
"!CMAKE_CMD!" -A x64 ..

if %ERRORLEVEL% neq 0 (
    echo.
    echo [ERROR] Configuration failed.
    echo Make sure "Desktop development with C++" is installed in Visual Studio Installer.
    cd ..
    pause
    exit /b 1
)

echo.
echo Building Release version (this can take a few minutes)...
"!CMAKE_CMD!" --build . --config Release --parallel

if %ERRORLEVEL% neq 0 (
    echo.
    echo [ERROR] Compilation failed. Look at the messages above.
    cd ..
    pause
    exit /b 1
)

if exist "Release\DesktopVisualEnhanceOverlay.exe" (
    copy /y "Release\DesktopVisualEnhanceOverlay.exe" "..\DesktopVisualEnhanceOverlay.exe" >nul
    copy /y "Release\DesktopVisualEnhanceOverlay.exe" "..\..\DesktopVisualEnhanceOverlay.exe" >nul
    echo.
    echo ==============================================================================
    echo [SUCCESS] Real Direct3D 11 engine built successfully!
    echo ==============================================================================
) else (
    echo.
    echo [ERROR] Build finished but the .exe was not found.
)

cd ..
echo.
pause