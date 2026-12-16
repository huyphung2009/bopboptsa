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
py -3 --version >nul 2>&1
if not errorlevel 1 goto ready
python --version >nul 2>&1
if not errorlevel 1 goto python_ready
winget install -e --id Python.Python.3.11 --accept-package-agreements --accept-source-agreements
if errorlevel 1 exit /b 1
for /f "delims=" %%P in ('powershell -NoProfile -Command "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"') do set "PATH=%%P"
set "PATH=%LocalAppData%\Programs\Python\Launcher;%LocalAppData%\Programs\Python\Python311;%LocalAppData%\Programs\Python\Python311\Scripts;%PATH%"
py -3 --version >nul 2>&1
if errorlevel 1 exit /b 1
:ready
py -3 -m pip install -r scripts\pipeline\requirements.txt
if errorlevel 1 exit /b 1
py -3 scripts\pipeline\run_all.py
exit /b %errorlevel%

:python_ready
python -m pip install -r scripts\pipeline\requirements.txt
if errorlevel 1 exit /b 1
python scripts\pipeline\run_all.py
exit /b %errorlevel%
