@echo off
title TWF Host + Cloudflare Tunnel
cd /d "%~dp0"
set "GITHUB_HOST_TOKEN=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"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Start-TWF-Host.ps1"
pause
