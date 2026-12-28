@echo off
setlocal
cd /d "%~dp0"
title Hability - serveur local
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js est introuvable. Installe Node.js ou utilise le terminal habituel du projet.
  pause
  exit /b 1
)
if not exist "node_modules\vite\bin\vite.js" (
  echo Dependances manquantes. Lance npm install dans le dossier du projet.
  pause
  exit /b 1
)
if not exist "dist\index.html" (
  echo Build absent. Lance npm run build avant de reessayer.
  pause
  exit /b 1
)
echo Hability : http://127.0.0.1:4173/
echo Garde cette fenetre ouverte pendant tes tests. Ctrl+C pour arreter.
node "node_modules\vite\bin\vite.js" preview --host 127.0.0.1 --port 4173 --strictPort --open
echo Le serveur est arrete.
pause
