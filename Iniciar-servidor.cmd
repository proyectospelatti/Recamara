@echo off
setlocal
title Cota 17 - Servidor de partida
pushd "%~dp0" || goto :failure
where.exe node.exe >nul 2>&1
if errorlevel 1 goto :missing_node
node.exe -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" >nul 2>&1
if errorlevel 1 goto :missing_node
if not exist "src\server.js" goto :missing_files
if not exist "src\map.js" goto :missing_files
if not exist "src\shared.js" goto :missing_files
if not exist "node_modules\ws\package.json" goto :missing_files
if not exist "public\index.html" goto :missing_files
if not defined HOST set "HOST=0.0.0.0"
if not defined PORT set "PORT=8787"
node.exe "src\server.js"
if errorlevel 1 goto :failure
popd
exit /b 0

:missing_node
echo Hace falta Node.js 24 o posterior. Puedes instalarlo desde https://nodejs.org/
echo Al terminar, vuelve a abrir este archivo.
goto :failure

:missing_files
echo Faltan archivos del juego. Extrae el ZIP completo y abre este archivo desde esa carpeta.

:failure
echo.
pause
popd
exit /b 1
