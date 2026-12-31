@echo off
chcp 65001 >nul
title Robô do WhatsApp
if not exist "%~dp0windows\instalar.ps1" (
  echo Extraia todos os arquivos antes de instalar.
  pause
  exit /b 1
)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\instalar.ps1"
pause
