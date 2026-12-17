@echo off
setlocal
chcp 65001 >nul
set "ELECTRON_RUN_AS_NODE=1"
set "ROOT=%~dp0"
set "RAKZA_MEASURE_ROOT=%ROOT%"
if exist "%ROOT%Rakza.exe" (
  "%ROOT%Rakza.exe" "%ROOT%resources\app\measure-local.js"
) else if exist "%ROOT%..\..\Rakza.exe" (
  "%ROOT%..\..\Rakza.exe" "%ROOT%measure-local.js"
) else (
  echo Rakza.exe not found. Open this file from the Rakza installation folder.
)
if errorlevel 1 echo Could not finish. Check rakza-measure-results for details.
pause
