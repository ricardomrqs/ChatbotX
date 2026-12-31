@echo off
chcp 65001 >nul
title Adicionar pessoa ao robô
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\instalar.ps1" -NovaPessoa
pause
