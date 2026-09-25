@echo off
:: ============================================================================
::  OptiShade - Prepare For GitHub
::
::  What it does, in order:
::    1. Makes sure "origin" points at your GitHub repo (adds it if missing)
::    2. Creates/updates .gitignore with the right entries
::    3. Untracks files git already knows about but shouldn't (node_modules,
::       build output, exes, logs, local env/profile files) - THESE FILES
::       STAY ON YOUR DISK, they are only removed from git's tracking.
::    4. Flags it if both bun.lock and package-lock.json exist
::    5. Stages everything else, shows you git status, and asks before
::       committing
::    6. Asks before pushing to GitHub (handles the "repo already has a
::       README" conflict interactively if it comes up)
::
::  HOW TO USE
::    - Put this file INSIDE the OptiShade folder (next to package.json).
::    - Double-click it. Use a normal window, NOT "Run as administrator".
::    - Needs Git for Windows installed.
::    - Your repo is private, so the first push will ask you to sign in.
::      Use a Personal Access Token as the password (GitHub no longer
::      accepts your normal account password), or set up SSH beforehand.
:: ============================================================================
setlocal EnableExtensions EnableDelayedExpansion
title OptiShade - Prepare For GitHub

:: ---- your repo ----
set "REPO_URL=https://github.com/Montyscripts/Opti-Shade.git"

:: ---- find the project folder ----
set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
if not exist "%ROOT%\package.json" goto err_project
if not exist "%ROOT%\.git" goto err_notgit
cd /d "%ROOT%"

echo ==============================================================================
echo   OPTISHADE - PREPARE FOR GITHUB
echo ==============================================================================
echo   Folder: %ROOT%
echo.

where git >nul 2>&1
if errorlevel 1 goto err_git

:: ============================================================================
:: [1/6] Remote
:: ============================================================================
echo [1/6] Checking the "origin" remote...
git remote get-url origin >nul 2>&1
if errorlevel 1 (
    git remote add origin "%REPO_URL%"
    echo       Added origin - %REPO_URL%
) else (
    for /f "delims=" %%U in ('git remote get-url origin') do echo       origin is already set to: %%U
)

:: ============================================================================
:: [2/6] .gitignore
:: ============================================================================
echo.
echo [2/6] Checking .gitignore...
if not exist ".gitignore" type nul > ".gitignore"

call :ensure_ignored "node_modules/"
call :ensure_ignored "native-windows/build/"
call :ensure_ignored "dist/"
call :ensure_ignored "build/"
call :ensure_ignored "*.exe"
call :ensure_ignored "*.log"
call :ensure_ignored ".env"
call :ensure_ignored "custom_profile.json"
echo       Done.

:: ============================================================================
:: [3/6] Untrack files that should not be in git (kept on disk)
:: ============================================================================
echo.
echo [3/6] Untracking files that should be ignored ^(nothing is deleted from disk^)...
call :untrack "node_modules"
call :untrack "native-windows/build"
call :untrack "dist"
call :untrack "build"
call :untrack "OptiShade.exe"
call :untrack "DesktopVisualEnhanceOverlay.exe"
call :untrack "localhost_server.log"
call :untrack ".env"
call :untrack "custom_profile.json"
echo       Done.

:: ============================================================================
:: [4/6] Duplicate lockfile check
:: ============================================================================
echo.
echo [4/6] Checking for duplicate lockfiles...
if exist "bun.lock" if exist "package-lock.json" (
    echo       [WARN] Both bun.lock and package-lock.json exist.
    echo              Your launcher uses "npm install", so package-lock.json is the
    echo              one that matters. Not deleting anything automatically - remove
    echo              bun.lock yourself if you are not using Bun.
) else (
    echo       OK - only one lockfile present.
)

:: ============================================================================
:: [5/6] Stage, review, and commit
:: ============================================================================
echo.
echo [5/6] Staging changes...
git add -A
echo.
echo       ---- git status ----
git status
echo       ---------------------
echo.
set /p DOCOMMIT="Commit these changes now? (y/n): "
if /i not "%DOCOMMIT%"=="y" (
    echo       Skipped commit. Nothing was pushed. You can run this file again later.
    goto done
)

set /p MSG="Commit message (Enter for default): "
if "%MSG%"=="" set "MSG=Clean up repo: ignore build artifacts, node_modules, logs"
git commit -m "%MSG%"
if errorlevel 1 (
    echo       Nothing to commit, or commit failed - see the messages above.
    goto done
)

:: ============================================================================
:: [6/6] Push
:: ============================================================================
echo.
set /p DOPUSH="Push to GitHub now? (y/n): "
if /i not "%DOPUSH%"=="y" (
    echo       Skipped push. Your commit is saved locally - push later with: git push
    goto done
)

for /f "delims=" %%B in ('git rev-parse --abbrev-ref HEAD') do set "BRANCH=%%B"
echo       Pushing branch "%BRANCH%" to origin...
echo       ^(This is private, so GitHub may ask you to sign in - use a Personal
echo         Access Token as the password, not your normal GitHub password.^)
git push -u origin "%BRANCH%"
if not errorlevel 1 goto done

echo.
echo       [WARN] Push was rejected. This usually means the GitHub repo already
echo              has a commit in it ^(e.g. a README you added when creating it^),
echo              so your local history and GitHub's history don't match yet.
echo.
echo       1 = Merge GitHub's files into your local repo, then push ^(safe - keeps both^)
echo       2 = Force push - your local repo overwrites what's on GitHub ^(use only if
echo           the GitHub repo has nothing you need to keep^)
echo       3 = Skip - I will sort it out myself later
set /p FIXCHOICE="Choose 1, 2, or 3: "
if "%FIXCHOICE%"=="1" (
    git pull origin "%BRANCH%" --allow-unrelated-histories
    if errorlevel 1 (
        echo       Pull hit a conflict - resolve it manually, then run:
        echo         git push -u origin "%BRANCH%"
    ) else (
        git push -u origin "%BRANCH%"
    )
) else if "%FIXCHOICE%"=="2" (
    set /p CONFIRM="Are you sure? This overwrites the GitHub repo's content (y/n): "
    if /i "!CONFIRM!"=="y" git push -u origin "%BRANCH%" --force
) else (
    echo       Skipped. Push later yourself once you've sorted it out.
)

:done
echo.
echo Done. Review the results above.
pause
exit /b 0

:: ============================================================================
:: Errors
:: ============================================================================
:err_project
echo.
echo [ERROR] Cannot find package.json here. Put this file INSIDE the OptiShade
echo         folder and run it again.
goto fail

:err_notgit
echo.
echo [ERROR] No .git folder found here. Run "git init" first, or run this from
echo         inside the already-cloned repo.
goto fail

:err_git
echo.
echo [ERROR] git was not found on PATH. Install Git for Windows from
echo         https://git-scm.com/download/win then run this file again.
goto fail

:fail
echo.
pause
exit /b 1

:: ============================================================================
:: Helpers
:: ============================================================================
:: Adds %~1 to .gitignore only if that exact line is not already present
:ensure_ignored
findstr /x /c:"%~1" ".gitignore" >nul 2>&1
if errorlevel 1 (
    echo %~1>>".gitignore"
    echo       + added %~1
) else (
    echo       already present: %~1
)
exit /b 0

:: Untracks a path from git if git currently tracks anything under it
:: (the files themselves are left on disk - only git's index is changed)
:untrack
set "FOUND="
for /f "delims=" %%F in ('git ls-files "%~1" 2^>nul') do set "FOUND=1"
if defined FOUND (
    git rm -r --cached "%~1" >nul 2>&1
    echo       untracked: %~1
)
exit /b 0
