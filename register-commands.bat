@echo off
setlocal
cd /d "%~dp0"

echo === Register Discord /news command ===
echo.

if "%DISCORD_APP_ID%"=="" set "DISCORD_APP_ID=1587048239369166992"
echo Application ID: %DISCORD_APP_ID%

if "%DISCORD_BOT_TOKEN%"=="" (
  for /f "usebackq delims=" %%T in (`powershell -NoProfile -Command "$s = Read-Host 'Bot Token (hidden)' -AsSecureString; [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))"`) do set "DISCORD_BOT_TOKEN=%%T"
)

if "%DISCORD_APP_ID%"=="" (
  echo Missing Application ID.
  goto :end
)
if "%DISCORD_BOT_TOKEN%"=="" (
  echo Missing Bot Token.
  goto :end
)

if not exist node_modules (
  echo Installing packages...
  call npm.cmd install
)

echo.
call npm.cmd run register-commands
echo.
if errorlevel 1 (
  echo FAILED. Check the Application ID and Bot Token.
) else (
  echo DONE. Restart Discord with Ctrl+R, then type /news
)

:end
endlocal
pause
