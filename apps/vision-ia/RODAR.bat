@echo off
title Visual AI - Iniciando...
cd /d "%~dp0"

echo.
echo   ============================================
echo    VISUAL AI - Inicio rapido
echo   ============================================
echo.

where npm >nul 2>nul
if errorlevel 1 (
  echo   [ERRO] npm nao encontrado. Instale o Node.js 20.19 ou superior.
  echo   Download: https://nodejs.org/
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo   Instalando dependencias na primeira vez...
  call npm install
  if errorlevel 1 (
    echo   [ERRO] Falha ao instalar dependencias.
    pause
    exit /b 1
  )
)

echo   Abrindo servidores...
echo   Interface: http://localhost:5180
echo   API:       http://127.0.0.1:8787/api
echo.
echo   Pressione CTRL+C na janela "Visual AI" para parar.
echo.

start "Visual AI" cmd /k "npm run rodar"

timeout /t 9 >nul
start "" "http://localhost:5180"

echo   Pronto! O navegador foi aberto.
echo   Se a pagina ainda nao carregar, aguarde alguns segundos.
timeout /t 4 >nul
exit /b 0
