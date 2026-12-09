@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo === Rakza / faster-whisper setup ===
echo This installs a local speech-to-text engine in this folder. It runs on your CPU only.
echo First time needs internet to download the package and the model.
echo.
if not exist .venv (
  py -3 -m venv .venv 2>nul || python -m venv .venv
)
if not exist .venv\Scripts\python.exe (
  echo Could not create the Python environment. Install Python 3.10 or newer from python.org then run this again.
  pause
  exit /b 1
)
call .venv\Scripts\activate.bat
python -m pip install --upgrade pip
pip install faster-whisper
echo.
echo Done. Now drag any voice note onto transcribe.bat
pause
