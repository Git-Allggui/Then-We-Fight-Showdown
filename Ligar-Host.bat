@echo off
set "TWF_HOST_PIN=agtwf"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Start-TWF-Host.ps1"
pause
