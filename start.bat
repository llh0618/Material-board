@echo off
setlocal
cd /d "%~dp0"
set "ELECTRON_RUN_AS_NODE="

if not exist "dist-electron\main.cjs" (
  echo [MaterialBoard] First-time build...
  call npm run build
  if errorlevel 1 (
    echo [MaterialBoard] Build failed. Press any key to exit.
    pause >nul
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo [MaterialBoard] Building UI...
  call npm run build
  if errorlevel 1 (
    echo [MaterialBoard] Build failed. Press any key to exit.
    pause >nul
    exit /b 1
  )
)

if not exist "node_modules\electron\dist\electron.exe" (
  echo [MaterialBoard] Missing Electron binary. Run npm install first.
  pause >nul
  exit /b 1
)

if not exist "data" mkdir "data"

start "" /D "%~dp0" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0." --user-data-dir="%~dp0data"
