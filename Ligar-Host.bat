@echo off
title TWF Host + Cloudflare Tunnel
cd /d "%~dp0"
set "GITHUB_HOST_TOKEN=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"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Start-TWF-Host.ps1"
pause
