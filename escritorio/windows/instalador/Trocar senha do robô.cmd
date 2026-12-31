@echo off
chcp 65001 >nul
title Trocar senha do robô
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\instalar.ps1" -TrocarSenha
pause
