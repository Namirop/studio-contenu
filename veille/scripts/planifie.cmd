@echo off
rem scripts/planifie.cmd
rem Lance par la tache planifiee "kairn-veille" tous les 14 jours, sans session ouverte.
rem Une tache sans session n'herite pas toujours du PATH de l'utilisateur : on le fixe ici.
rem Arguments facultatifs transmis a veille.mjs (ex. : --dry-run pour tester la tache).
rem Fichier volontairement en ASCII : cmd lit mal les accents.

setlocal
chcp 65001 > nul
set "PATH=C:\Program Files\nodejs;C:\Python314;C:\Users\romai\AppData\Local\Microsoft\WinGet\Links;%PATH%"
cd /d "%~dp0.."

for /f %%d in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set "HORODATAGE=%%d"
if not exist donnees\journaux mkdir donnees\journaux

node veille.mjs %* > "donnees\journaux\%HORODATAGE%.log" 2>&1
exit /b %ERRORLEVEL%
