@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
title OptiShade - NeuralScreen setup

rem Usage:  Setup-NeuralScreen.bat  [path to NeuralScreen folder OR neuralscreen-v1_6_0-full.zip]
rem With no argument it looks next to this folder and in Downloads.

set "SRC=%~1"
if not defined SRC (
  for %%D in ("%~dp0..\NeuralScreen" "%~dp0..\neuralscreen-v1_6_0-full" "%USERPROFILE%\Downloads\NeuralScreen" "%USERPROFILE%\Downloads\neuralscreen-v1_6_0-full") do (
    if not defined SRC if exist "%%~D\main.py" set "SRC=%%~D"
  )
)
if not defined SRC (
  for %%Z in ("%~dp0..\neuralscreen-v1_6_0-full.zip" "%USERPROFILE%\Downloads\neuralscreen-v1_6_0-full.zip") do (
    if not defined SRC if exist "%%~Z" set "SRC=%%~Z"
  )
)
if not defined SRC (
  echo.
  echo Could not find NeuralScreen automatically.
  echo Drag your NeuralScreen folder ^(or the neuralscreen-v1_6_0-full.zip^) onto this file,
  echo or run:  Setup-NeuralScreen.bat "C:\path\to\NeuralScreen"
  pause & exit /b 1
)

rem --- zip -> extract to a temp folder first ---------------------------------
if /i "%SRC:~-4%"==".zip" (
  echo Extracting %SRC% ...
  set "TMPX=%TEMP%\optishade_ns_extract"
  if exist "!TMPX!" rmdir /s /q "!TMPX!"
  powershell -NoProfile -Command "Expand-Archive -LiteralPath '%SRC%' -DestinationPath '!TMPX!' -Force" || (echo Extract failed & pause & exit /b 1)
  set "SRC=!TMPX!"
  if not exist "!SRC!\main.py" for /d %%S in ("!TMPX!\*") do if exist "%%S\main.py" set "SRC=%%S"
)

if not exist "%SRC%\main.py" ( echo main.py not found in "%SRC%" & pause & exit /b 1 )
if not exist "%SRC%\native\nvngx_dlssnr.dll" ( echo native\nvngx_dlssnr.dll missing in "%SRC%" - use the FULL release archive & pause & exit /b 1 )

echo Copying NeuralScreen from "%SRC%" ...
robocopy "%SRC%" "%~dp0neuralscreen" /E /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 ( echo Copy failed & pause & exit /b 1 )

echo Applying OptiShade integration ...
copy /Y "%~dp0neuralscreen-overlay\*.py" "%~dp0neuralscreen\" >nul || ( echo Patch copy failed & pause & exit /b 1 )

if not exist "%~dp0neuralscreen\runtime\pythonw.exe" echo NOTE: no bundled runtime found - OptiShade will use pythonw from your PATH.

echo.
echo Done. Start OptiShade as usual and open section 6 - NeuralScreen.
pause
