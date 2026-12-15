@echo off
chcp 65001 >nul
cd /d "%~dp0"
git add .
git diff --cached --quiet
if %errorlevel%==0 exit /b 0
git commit -m "chore(auto): cap nhat du lieu de TSA"
git push
