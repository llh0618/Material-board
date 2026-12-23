@echo off
setlocal
cd /d "%~dp0"
set "ELECTRON_RUN_AS_NODE="

if not exist "data" mkdir "data"

echo [MaterialBoard] Starting in debug mode...
"%~dp0node_modules\electron\dist\electron.exe" "%~dp0." --user-data-dir="%~dp0data" --enable-logging=stderr
echo.
echo [MaterialBoard] Exited with code %ERRORLEVEL%.
pause
