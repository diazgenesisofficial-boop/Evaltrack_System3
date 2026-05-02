@echo off
echo EvalTrack Server Starter
echo =======================

echo 1. Checking for existing server on port 3000...
netstat -ano | findstr :3000 >nul
if %errorlevel% == 0 (
    echo Port 3000 is in use. Stopping existing server...
    for /f "tokens=5" %%a in ('netstat -ano ^| findstr :3000') do (
        taskkill /PID %%a /F >nul 2>&1
    )
    echo Existing server stopped.
)

echo 2. Starting EvalTrack server...
echo Database: %1
echo.
npm run dev

pause
