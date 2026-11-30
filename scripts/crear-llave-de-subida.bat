@echo off
rem Abre el programa que crea la llave de subida de Mercaboot (ver crear-llave-de-subida.ps1).
chcp 65001 > nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0crear-llave-de-subida.ps1"
