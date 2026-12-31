@echo off
chcp 65001 >nul
title Colocar vídeos no robô
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\instalar.ps1" -Videos
pause
