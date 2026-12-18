@echo off
setlocal
cd /d "%~dp0"
if not exist "%~dp0runtime\python.exe" (
  echo ERROR: Missing runtime. Extract the entire ZIP and try again.
  pause
  exit /b 1
)
set "BRYCEN_BPO3D_LAUNCH_ROOT=%~dp0"
powershell.exe -NoProfile -NonInteractive -WindowStyle Hidden -Command "$root=$env:BRYCEN_BPO3D_LAUNCH_ROOT; $entry=Join-Path $root 'app\portable_start.py'; Start-Process -FilePath (Join-Path $root 'runtime\python.exe') -ArgumentList @('-X','utf8',([string]::Concat([char]34,$entry,[char]34)),'--hidden') -WorkingDirectory $root -WindowStyle Hidden -ErrorAction Stop"
if errorlevel 1 (
  echo Could not start. Check workspace\server.log for startup details.
  pause
  exit /b 1
)
