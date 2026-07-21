@echo off
title APA7 Server - Panel Parental
cd /d "%~dp0"

echo ====================================
echo   APA 7 Server - Panel de Monitoreo
echo ====================================
echo.

REM Inicializar base de datos
echo [1/3] Inicializando base de datos...
node server/src/db/init.js
if %errorlevel% neq 0 (
    echo ERROR: Fallo al inicializar la base de datos
    pause
    exit /b 1
)

REM Crear carpeta storage
if not exist "server\storage" mkdir "server\storage"

REM Iniciar servidor
echo [2/3] Iniciando servidor en puerto 3456...
echo [3/3] Abriendo http://localhost:3456
echo.
echo Parent Dashboard: http://localhost:3456
echo Para exponer a internet: cloudflared tunnel --url http://localhost:3456
echo.
echo Presiona Ctrl+C para detener el servidor.
echo ====================================
echo.

node server/src/index.js

pause
