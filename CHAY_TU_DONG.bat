@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 scripts\pipeline\run_all.py
) else (
  python scripts\pipeline\run_all.py
)
if errorlevel 1 (
  echo Pipeline failed. Check the error above and scripts\pipeline\.env.
  pause
  exit /b 1
)
echo Pipeline completed successfully.
call DAY_GITHUB.bat
pause
