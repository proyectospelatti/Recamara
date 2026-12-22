@echo off
setlocal
title Cota 17 - Servidor de partida
pushd "%~dp0" || goto :failure
rem Usa el Node.js que viene en la carpeta "node"; si no esta, el instalado en la PC.
set "NODE=%~dp0node\node.exe"
if exist "%NODE%" goto :have_node
set "NODE=node.exe"
where.exe node.exe >nul 2>&1
if errorlevel 1 goto :missing_node
"%NODE%" -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" >nul 2>&1
if errorlevel 1 goto :missing_node
:have_node
if not exist "src\server.js" goto :missing_files
if not exist "node_modules\ws\package.json" goto :missing_files
if not exist "public\index.html" goto :missing_files
if not defined HOST set "HOST=0.0.0.0"
if not defined PORT set "PORT=8787"
if defined C17_MAPA goto :run
echo.
echo   Elegi el mapa:   1 = Valle Norte    2 = Quebrada Roja
choice /c 12 /t 12 /d 1 /n /m "  Mapa (en 12 segundos arranca Valle Norte): "
if errorlevel 2 (set "C17_MAPA=quebrada") else (set "C17_MAPA=valle")
:run
echo Abriendo el juego en el navegador: http://127.0.0.1:%PORT%/
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:%PORT%/"
"%NODE%" "src\server.js"
if errorlevel 1 goto :failure
popd
exit /b 0

:missing_node
echo Falta la carpeta "node" con node.exe. Vuelve a extraer el ZIP completo.
goto :failure

:missing_files
echo Faltan archivos del juego. Extrae el ZIP completo y abre este archivo desde esa carpeta.

:failure
echo.
pause
popd
exit /b 1
