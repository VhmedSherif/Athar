@echo off
setlocal EnableDelayedExpansion
chcp 65001 >nul
cd /d "%~dp0"

echo ============================================================
echo   Athar Autonomous Engine - One-Click GitHub Uploader
echo   Target Repo: https://github.com/VhmedSherif/Athar.git
echo ============================================================
echo.

where git >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Git is not installed or not in PATH.
    echo Please install Git from https://git-scm.com/download/win and try again.
    pause
    exit /b 1
)

if not exist ".git" (
    echo [1/5] Initializing Git repository...
    git init
) else (
    echo [1/5] Git repository already initialized.
)

git config user.name >nul 2>nul
if errorlevel 1 git config user.name "VhmedSherif"
git config user.email >nul 2>nul
if errorlevel 1 git config user.email "VhmedSherif@users.noreply.github.com"

echo [2/5] Setting branch to main and linking remote...
git branch -M main
git remote remove origin >nul 2>nul
git remote add origin https://github.com/VhmedSherif/Athar.git

echo [3/5] Staging all Athar engine files (including .github/workflows)...
git add -A

git diff --cached --quiet
if errorlevel 1 (
    echo [4/5] Creating commit...
    git commit -m "feat: deploy Athar autonomous daily 3-platform publisher"
) else (
    echo [4/5] Working tree already committed.
)

echo [5/5] Pushing to https://github.com/VhmedSherif/Athar.git ...
git push -u origin main
if errorlevel 1 (
    echo.
    echo [INFO] Remote has existing initial files ^(e.g. README/License^). Syncing and pushing...
    git pull origin main --allow-unrelated-histories --no-edit
    git push -u origin main
)

if errorlevel 1 (
    echo.
    echo [ERROR] Push failed. Make sure https://github.com/VhmedSherif/Athar exists and you are signed in to Git.
    pause
    exit /b 1
)

echo.
echo ============================================================
echo   [SUCCESS] Uploaded cleanly to VhmedSherif/Athar !
echo   Opening GitHub Actions permissions and Secrets pages...
echo ============================================================
start "" "https://github.com/VhmedSherif/Athar/settings/actions"
start "" "https://github.com/VhmedSherif/Athar/settings/secrets/actions"
pause
