@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo No se encontro Node.js. Es necesario para iniciar AnimationEngine.
  pause
  exit /b 1
)
node launch.mjs
if errorlevel 1 pause
