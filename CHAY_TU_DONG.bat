@echo off
powercfg -change -standby-timeout-ac 0
chcp 65001 >nul
setlocal
cd /d "%~dp0"
if /i "%~1"=="--worker" goto worker
powershell -NoProfile -ExecutionPolicy Bypass -Command "& cmd.exe /d /c 'CHAY_TU_DONG.bat --worker' 2>&1 | Tee-Object -FilePath 'scripts\pipeline\run.log' -Append"
exit /b %errorlevel%

:worker
set PYTHONUNBUFFERED=1
set PYTHONIOENCODING=utf-8
set PIP_NO_INDEX=1
set PIP_DISABLE_PIP_VERSION_CHECK=1
echo === Pipeline startup using existing virtual environment ===
"D:\bopbop-tsa\bopboptsa\.venv-pipeline\Scripts\python.exe" --version
"D:\bopbop-tsa\bopboptsa\.venv-pipeline\Scripts\python.exe" scripts\pipeline\run_all.py
exit /b %errorlevel%
