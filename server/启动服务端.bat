@echo off
cd /d "%~dp0"
if not exist "D:\MINICONDA\python.exe" (
  echo python not found: D:\MINICONDA\python.exe
  pause
  exit /b 1
)
"D:\MINICONDA\python.exe" server.py 8791
pause
