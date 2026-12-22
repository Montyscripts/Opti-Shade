@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

:: Handle CLI restore command directly if passed
if /i "%~1"=="--restore" goto do_restore
if /i "%~1"=="-r" goto do_restore

:: 1. Keep console window open on double-click so the window NEVER flashes and closes
if not "%~1"=="--internal" (
    cmd /k ""%~f0" --internal %*"
    exit /b
)
shift

title OptiShade Desktop Visual Enhancement Overlay (Standalone)

echo ==============================================================================
echo        OPTISHADE DESKTOP VISUAL ENHANCEMENT OVERLAY (Windows 11 / 10)
echo    Hardware-Accelerated Direct3D 11 Desktop Capture and Shader Pipeline
echo ==============================================================================
echo.

:: 2. Terminate any previous overlay instances to ensure a clean single process
taskkill /F /IM WindowsOverlay.exe >nul 2>&1
taskkill /F /IM DesktopVisualEnhanceOverlay.exe >nul 2>&1

:: 3. PID of THIS launcher (the cmd.exe running this script) so the engine's
:: parent-PID watchdog points at a live process. The old code captured $pid
:: of a short-lived PowerShell helper, which exits immediately and leaves the
:: watchdog watching a dead process. A helper's parent IS this cmd.exe, so
:: ask PowerShell for its own parent process ID instead.
:: If the PID cannot be determined, --parent-pid is omitted (watchdog off)
:: rather than pointing the engine at a dead process.
set BATCH_PID=0
for /f %%i in ('powershell -NoProfile -Command "$me=[System.Diagnostics.Process]::GetCurrentProcess().Id; (Get-CimInstance Win32_Process -Filter $('ProcessId=' + $me)).ParentProcessId" 2^>nul') do set BATCH_PID=%%i
set "PARENT_ARG="
if not "%BATCH_PID%"=="0" set "PARENT_ARG=--parent-pid %BATCH_PID%"
if "%BATCH_PID%"=="0" echo [WARN] Could not determine the launcher PID; the engine's parent-PID watchdog will be disabled for this run.

:: 4. Prioritize the REAL Direct3D 11 C++ Engine
:check_engines
set OVERLAY_EXE=
set IS_REAL_D3D11=0

if exist "native-windows\build\Release\DesktopVisualEnhanceOverlay.exe" (
    set "OVERLAY_EXE=native-windows\build\Release\DesktopVisualEnhanceOverlay.exe"
    set IS_REAL_D3D11=1
) else if exist "native-windows\DesktopVisualEnhanceOverlay.exe" (
    set "OVERLAY_EXE=native-windows\DesktopVisualEnhanceOverlay.exe"
    set IS_REAL_D3D11=1
) else if exist "build\Release\DesktopVisualEnhanceOverlay.exe" (
    set "OVERLAY_EXE=build\Release\DesktopVisualEnhanceOverlay.exe"
    set IS_REAL_D3D11=1
)

:: If the real D3D11 engine was NOT found, prompt user to build it or choose fallback
if "!IS_REAL_D3D11!"=="0" goto show_engine_menu
goto prepare_launch

:show_engine_menu
echo.
echo ==============================================================================
echo  [NOTICE] REAL DIRECT3D 11 ENGINE NOT YET COMPILED
echo ==============================================================================
echo  The real Direct3D 11 native engine captures desktop frames directly via DXGI
echo  and applies true GPU Contrast-Adaptive Sharpening (CAS) and filmic color grading
echo  directly to pixels with full game and application visibility.
echo.
echo  DesktopVisualEnhanceOverlay.exe was not found in:
echo    * native-windows\build\Release\DesktopVisualEnhanceOverlay.exe
echo    * native-windows\DesktopVisualEnhanceOverlay.exe
echo    * build\Release\DesktopVisualEnhanceOverlay.exe
echo ==============================================================================
echo  CHOOSE AN OPTION:
echo.

:menu_prompt
echo   [B] BUILD the Real D3D11 Overlay Now (Recommended)
echo   [F] Run Limited C# Fallback (Low quality)
echo   [Q] Quit
echo.
set "USER_ENGINE_CHOICE="
set /p USER_ENGINE_CHOICE="Enter choice [B/F/Q]: "

if not defined USER_ENGINE_CHOICE (
    echo.
    echo Please enter B, F, or Q.
    pause
    goto show_engine_menu
)

if /i "%USER_ENGINE_CHOICE%"=="b" goto do_build_d3d11
if /i "%USER_ENGINE_CHOICE%"=="build" goto do_build_d3d11
if /i "%USER_ENGINE_CHOICE%"=="f" goto setup_cs_fallback
if /i "%USER_ENGINE_CHOICE%"=="fallback" goto setup_cs_fallback
if /i "%USER_ENGINE_CHOICE%"=="q" goto exit_launcher
if /i "%USER_ENGINE_CHOICE%"=="quit" goto exit_launcher

echo.
echo Unrecognized option "%USER_ENGINE_CHOICE%".
pause
goto show_engine_menu

goto prepare_launch

:do_build_d3d11
echo.
echo ==============================================================================
echo [BUILD] Launching native-windows\build.bat to compile the Real D3D11 Overlay...
echo ==============================================================================
echo.
if exist "native-windows\build.bat" (
    call "native-windows\build.bat"
) else if exist "build.bat" (
    call "build.bat"
) else (
    echo [ERROR] Could not find native-windows\build.bat!
    echo.
    echo Press any key to close this window...
    pause >nul
    exit /b 1
)

:: Re-check if D3D11 binary was created
if exist "native-windows\build\Release\DesktopVisualEnhanceOverlay.exe" (
    set "OVERLAY_EXE=native-windows\build\Release\DesktopVisualEnhanceOverlay.exe"
    set IS_REAL_D3D11=1
    goto prepare_launch
) else if exist "native-windows\DesktopVisualEnhanceOverlay.exe" (
    set "OVERLAY_EXE=native-windows\DesktopVisualEnhanceOverlay.exe"
    set IS_REAL_D3D11=1
    goto prepare_launch
) else if exist "build\Release\DesktopVisualEnhanceOverlay.exe" (
    set "OVERLAY_EXE=build\Release\DesktopVisualEnhanceOverlay.exe"
    set IS_REAL_D3D11=1
    goto prepare_launch
)

echo.
echo ==============================================================================
echo [NOTICE] Build did not complete or was cancelled.
echo ==============================================================================
echo Would you like to launch the limited C# fallback engine instead?
set "FALLBACK_CHOICE="
set /p FALLBACK_CHOICE="Run Limited C# Fallback? [Y/N, default N]: "
if /i "!FALLBACK_CHOICE!"=="Y" goto setup_cs_fallback

echo.
echo Press any key to close this window...
pause >nul
exit /b 1

:setup_cs_fallback
echo.
echo ==============================================================================
echo  [LIMITED FALLBACK] Launching legacy C# Gamma Ramp Engine
echo  NOTE: This engine only adjusts gamma curves and CANNOT apply real GPU
echo  Contrast-Adaptive Sharpening (CAS). For the real experience, run build.bat.
echo ==============================================================================
echo.

set SOURCE_FILE=engine\WindowsOverlay.cs
if not exist "!SOURCE_FILE!" (
    if exist "native-windows\engine\WindowsOverlay.cs" (
        set SOURCE_FILE=native-windows\engine\WindowsOverlay.cs
    )
)

set NEED_COMPILE=0
if not exist "WindowsOverlay.exe" (
    set NEED_COMPILE=1
) else (
    for /f %%a in ('powershell -NoProfile -Command "if ((Get-Item '%SOURCE_FILE%').LastWriteTime -gt (Get-Item 'WindowsOverlay.exe').LastWriteTime) { '1' } else { '0' }" 2^>nul') do set NEED_COMPILE=%%a
)

if "!NEED_COMPILE!"=="" set NEED_COMPILE=1

if !NEED_COMPILE! EQU 1 (
    echo [INFO] Compiling C# fallback engine...
    set CSC_PATH=%SystemRoot%\Microsoft.NET\Framework64\v4.0.30319\csc.exe
    if not exist "!CSC_PATH!" (
        set CSC_PATH=%SystemRoot%\Microsoft.NET\Framework\v4.0.30319\csc.exe
    )

    if exist "!CSC_PATH!" (
        if exist "!SOURCE_FILE!" (
            "!CSC_PATH!" /nologo /target:winexe /optimize+ /platform:x64 /r:System.Windows.Forms.dll /r:System.Drawing.dll /out:WindowsOverlay.exe "!SOURCE_FILE!"
            if exist "WindowsOverlay.exe" (
                set OVERLAY_EXE=WindowsOverlay.exe
            )
        )
    )

    if "!OVERLAY_EXE!"=="" (
        powershell -NoProfile -ExecutionPolicy Bypass -Command "Add-Type -TypeDefinition (Get-Content -Raw '%SOURCE_FILE%') -ReferencedAssemblies 'System.Windows.Forms','System.Drawing' -OutputAssembly 'WindowsOverlay.exe' -OutputType WindowsApplication" 2>nul
        if exist "WindowsOverlay.exe" (
            set OVERLAY_EXE=WindowsOverlay.exe
        )
    )
) else (
    set OVERLAY_EXE=WindowsOverlay.exe
)

if "!OVERLAY_EXE!"=="" (
    echo.
    echo [ERROR] Could not build C# fallback binary.
    echo.
    echo Press any key to close this window...
    pause >nul
    exit /b 1
)

goto prepare_launch

:prepare_launch
:: 5. Enumerate Connected Displays
echo.
echo [HARDWARE SCAN] Detecting connected displays...
for /f "tokens=*" %%a in ('powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; $i=1; foreach($s in [System.Windows.Forms.Screen]::AllScreens) { $p = if($s.Primary){' [PRIMARY]'}else{''}; Write-Output ('  Display ' + $i + ': ' + $s.DeviceName + ' (' + $s.Bounds.Width + 'x' + $s.Bounds.Height + ')' + $p); $i++ }" 2^>nul') do (
    echo %%a
)
echo.

:: 6. Handle Arguments: Monitor & Preset Selection
set TARGET_MON_ARG=
set TARGET_PROFILE_ARG=

:parse_args
if "%~1"=="" goto check_default_preset
if /i "%~1"=="--monitor" (
    set TARGET_MON_ARG=--monitor %~2
    shift
    shift
    goto parse_args
)
if /i "%~1"=="-m" (
    set TARGET_MON_ARG=--monitor %~2
    shift
    shift
    goto parse_args
)
if /i "%~1"=="--preset" (
    set TARGET_PROFILE_ARG=--profile %~2
    shift
    shift
    goto parse_args
)
if /i "%~1"=="-p" (
    set TARGET_PROFILE_ARG=--profile %~2
    shift
    shift
    goto parse_args
)

:check_default_preset
if not "%TARGET_PROFILE_ARG%"=="" goto args_done
set TARGET_PROFILE_ARG=--profile 0

:args_done

:: 7. Launch the Native Overlay Engine
if "!IS_REAL_D3D11!"=="1" (
    echo ==============================================================================
    echo  [ACTIVE ENGINE: REAL DIRECT3D 11 GPU SHADER OVERLAY]
    echo ==============================================================================
    echo  Binary     : !OVERLAY_EXE!
    echo  Technology : DXGI Desktop Duplication + Direct3D 11 Compute / Shaders
    echo  Features   : Contrast-Adaptive Sharpening ^(CAS^) + Filmic Color Grading
    echo  Quality    : Full GPU Pixel Enhancement ^(100%% Visible on all Games and Apps^)
    echo ==============================================================================
) else (
    echo ==============================================================================
    echo  [ACTIVE ENGINE: LIMITED C# FALLBACK ^(LOW QUALITY^)]
    echo ==============================================================================
    echo  Binary     : !OVERLAY_EXE!
    echo  Notice     : GPU Gamma Ramp mode only. Run native-windows\build.bat for real D3D11.
    echo ==============================================================================
)

echo [LAUNCH] Starting overlay engine...
start "" "%OVERLAY_EXE%" %PARENT_ARG% %TARGET_MON_ARG% %TARGET_PROFILE_ARG%

echo.
echo ==============================================================================
echo              OPTISHADE OVERLAY IS ACTIVE!
echo ==============================================================================
echo.
echo  GLOBAL KEYBOARD SHORTCUTS:
echo   * [Ctrl + Alt + E]           : Toggle enhancement ON / OFF instantly
echo   * [Ctrl + Alt + Right/Left]  : Cycle next / previous profile (1-9)
echo   * [Ctrl + Alt + R]           : Reset to HDR Dynamic Expand preset
echo   * [Ctrl + Alt + Q]           : QUIT Overlay ^& restore desktop cleanly
echo   * [Ctrl + Alt + Esc]         : Emergency disable
echo.
echo ==============================================================================
echo  CONSOLE COMMANDS:
echo   [1-9] Switch Profile   ^|   [B] Build/Rebuild Real D3D11 Engine   ^|   [Q] Quit
echo ==============================================================================
echo.

:wait_loop
set USER_INPUT=
set /p USER_INPUT="Select Profile [1-9] or Command [B/Q]: "
if "%USER_INPUT%"=="" goto wait_loop
if /i "%USER_INPUT%"=="q" goto cleanup
if /i "%USER_INPUT%"=="quit" goto cleanup
if /i "%USER_INPUT%"=="b" goto do_rebuild_from_loop
if /i "%USER_INPUT%"=="build" goto do_rebuild_from_loop
if /i "%USER_INPUT%"=="1" goto apply_p1
if /i "%USER_INPUT%"=="2" goto apply_p2
if /i "%USER_INPUT%"=="3" goto apply_p3
if /i "%USER_INPUT%"=="4" goto apply_p4
if /i "%USER_INPUT%"=="5" goto apply_p5
if /i "%USER_INPUT%"=="6" goto apply_p6
if /i "%USER_INPUT%"=="7" goto apply_p7
if /i "%USER_INPUT%"=="8" goto apply_p8
if /i "%USER_INPUT%"=="9" goto apply_p9

echo [WARN] Unknown input "%USER_INPUT%". Type 1-9 to switch profiles, B to rebuild, or Q to quit.
goto wait_loop

:do_rebuild_from_loop
echo [REBUILD] Rebuilding Direct3D 11 engine...
call "native-windows\build.bat"
goto check_engines

:apply_p1
call :write_profile 0
echo [ACTIVE] [Profile 1] HDR Dynamic Expand applied.
goto wait_loop

:apply_p2
call :write_profile 1
echo [ACTIVE] [Profile 2] Cinema 4K applied.
goto wait_loop

:apply_p3
call :write_profile 2
echo [ACTIVE] [Profile 3] Default Balanced applied.
goto wait_loop

:apply_p4
call :write_profile 3
echo [ACTIVE] [Profile 4] Tactical Game applied.
goto wait_loop

:apply_p5
call :write_profile 4
echo [ACTIVE] [Profile 5] Anime & Cel-Shaded applied.
goto wait_loop

:apply_p6
call :write_profile 5
echo [ACTIVE] [Profile 6] Night Reading applied.
goto wait_loop

:apply_p7
call :write_profile 6
echo [ACTIVE] [Profile 7] High Clarity applied.
goto wait_loop

:apply_p8
call :write_profile 7
echo [ACTIVE] [Profile 8] Natural Faithful applied.
goto wait_loop

:apply_p9
call :write_profile 8
echo [ACTIVE] [Profile 9] Custom Profile applied.
goto wait_loop

:: Write a profile selection where the engine actually reads it.
:: %1 = profile index, 0-based (key N selects index N-1, so keys 1-9 map to
:: indices 0-8; the old code wrote 6-9 for keys 6-9, leaving Night Reading
:: unreachable and key 9 out of range).
::   - C++ engine: %LOCALAPPDATA%\OptiShade\command.ini, the file its
::     ControlChannel polls (verified in native-windows/src/ControlChannel.cpp).
::     Written as a key=value line, preserving any settings already in the
::     file instead of truncating it.
::   - Legacy C# fallback: overlay_command.txt next to this launcher, in the
::     "profile:N" form that fallback watches for.
:write_profile
set "OPTISHADE_CMD_DIR=%LOCALAPPDATA%\OptiShade"
if not defined LOCALAPPDATA set "OPTISHADE_CMD_DIR=%TEMP%\OptiShade"
if not exist "%OPTISHADE_CMD_DIR%" mkdir "%OPTISHADE_CMD_DIR%" >nul 2>&1
powershell -NoProfile -Command "$f='%OPTISHADE_CMD_DIR%\command.ini'; $lines=@(); if (Test-Path $f) { $lines=@(Get-Content $f | Where-Object { $_ -notmatch '^\s*profile\s*=' }) }; $lines+='profile=%~1'; Set-Content -Path $f -Value $lines -Encoding ASCII" >nul 2>&1
echo profile:%~1 > "%~dp0overlay_command.txt"
goto :eof

:do_restore
echo [INFO] Restoring all displays...
set "RESTORED=0"
if exist "WindowsOverlay.exe" (
    "WindowsOverlay.exe" --restore
    set "RESTORED=1"
)
taskkill /F /IM DesktopVisualEnhanceOverlay.exe >nul 2>&1
if "%RESTORED%"=="1" (
    echo [OK] Displays restored to standard factory calibration.
) else (
    echo [WARN] No restore ran: the C# fallback ^(WindowsOverlay.exe^) is not present, so there was no gamma ramp to restore. The D3D11 engine was stopped above; if it had changed any display state, restart it and quit it cleanly with Ctrl+Alt+Q.
)
echo.
echo Press any key to close this window...
pause >nul
exit /b 0

:cleanup
echo.
echo [SHUTDOWN] Terminating overlay and restoring displays...
taskkill /F /IM DesktopVisualEnhanceOverlay.exe >nul 2>&1
taskkill /F /IM WindowsOverlay.exe >nul 2>&1
taskkill /F /IM csc.exe >nul 2>&1
taskkill /F /IM cvtres.exe >nul 2>&1
if exist "WindowsOverlay.exe" (
    "WindowsOverlay.exe" --restore >nul 2>&1
    echo [OK] Overlay closed cleanly.
    echo [OK] All displays restored cleanly.
) else (
    echo [OK] Overlay closed cleanly.
    echo [WARN] No display restore ran: the C# fallback ^(WindowsOverlay.exe^) is not present, so there was no gamma ramp to restore.
)
echo Goodbye!
echo.
echo Press any key to close this window...
pause >nul
exit /b 0

:exit_launcher
echo.
echo Exiting OptiShade Launcher.
echo.
echo Press any key to close this window...
pause >nul
exit /b 0
