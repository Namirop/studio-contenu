@echo off
rem scripts/planifie.cmd
rem Lance par la tache planifiee "studio-quotidien", chaque matin, sans session ouverte.
rem Une tache sans session n'herite pas toujours du PATH de l'utilisateur : on le complete ici.
rem Arguments facultatifs transmis a "veille.mjs quotidien" (ex. : --essai, --dry-run).
rem Journal : donnees\journaux\quotidien-<date>.log a la racine du studio. Code de retour : celui de node.
rem Fichier volontairement en ASCII : cmd lit mal les accents.

setlocal
chcp 65001 > nul
set "PATH=%ProgramFiles%\nodejs;%SystemDrive%\Python314;%LOCALAPPDATA%\Microsoft\WinGet\Links;%APPDATA%\npm;%PATH%"
cd /d "%~dp0.." || exit /b 3

set "JOURNAUX=..\donnees\journaux"
if not exist "%JOURNAUX%" mkdir "%JOURNAUX%"
for /f %%d in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmmss"') do set "HORODATAGE=%%d"

node veille.mjs quotidien %* > "%JOURNAUX%\quotidien-%HORODATAGE%.log" 2>&1
set "CODE=%ERRORLEVEL%"
>> "%JOURNAUX%\quotidien-%HORODATAGE%.log" echo Code de retour : %CODE%
exit /b %CODE%
