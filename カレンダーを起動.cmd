@echo off
setlocal
if not exist "%~dp0index.html" (
  echo Cannot find index.html. Keep this launcher inside the calendar folder.
  pause
  exit /b 1
)
start "" "%~dp0index.html"
exit /b
