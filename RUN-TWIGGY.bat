@echo off
setlocal
cd /d "%~dp0"
node run-local.mjs
if errorlevel 1 echo Twiggy stopped with an error. Read the message above.
echo.
pause
