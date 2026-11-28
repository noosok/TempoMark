@echo off
cd /d "%~dp0"
if not exist "node_modules\.bin\electron.cmd" (
    call npm.cmd ci
    if errorlevel 1 goto failed
)
call npm.cmd start
if errorlevel 1 goto failed
exit /b 0

:failed
echo.
echo TempoMark could not start. Check the error above.
echo Press any key to close this window.
pause >nul
exit /b 1
