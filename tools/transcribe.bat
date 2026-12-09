@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe (
  echo Run setup-transcribe.bat once first.
  pause
  exit /b 1
)
if "%~1"=="" (
  set /p FILE=Drag the audio file here then press Enter: 
) else (
  set FILE=%~1
)
call .venv\Scripts\activate.bat
python transcribe.py "%FILE%"
echo.
pause
