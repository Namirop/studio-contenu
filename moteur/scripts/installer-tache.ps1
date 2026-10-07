# scripts/installer-tache.ps1
# Crée la tâche planifiée « kairn-veille » : chaque semaine à 9 h, sans session ouverte
# (connexion S4U, aucun mot de passe stocké), rattrapée au démarrage suivant si la machine
# était éteinte. Chaque source garde sa propre fréquence (config.json, sources) : la tâche passe
# chaque semaine, TikTok est collecté à chaque passage, Meta un passage sur deux.
# À lancer dans un PowerShell administrateur : enregistrer une tâche S4U
# demande les droits d'administration.
#
# Vérifie ensuite la chaîne dans les mêmes conditions : une tâche jetable lance
# `veille.mjs --dry-run` (aucun appel payant) sans session, puis affiche son journal.

param(
  [datetime]$Premiere = "2026-10-01 09:00",
  [int]$Jours = 7
)

$ErrorActionPreference = "Stop"
$racine = Split-Path -Parent $PSScriptRoot
$script = Join-Path $racine "scripts\planifie.cmd"
$utilisateur = "$env:USERDOMAIN\$env:USERNAME"

$principal = New-ScheduledTaskPrincipal -UserId $utilisateur -LogonType S4U -RunLevel Limited
$reglages = New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable `
  -ExecutionTimeLimit (New-TimeSpan -Hours 2) -MultipleInstances IgnoreNew

# La vraie tâche.
Register-ScheduledTask -TaskName "kairn-veille" -Force `
  -Description "Veille concurrentielle kairn-veille, tous les $Jours jours" `
  -Action (New-ScheduledTaskAction -Execute $script -WorkingDirectory $racine) `
  -Trigger (New-ScheduledTaskTrigger -Daily -DaysInterval $Jours -At $Premiere) `
  -Principal $principal -Settings $reglages | Out-Null
$info = Get-ScheduledTaskInfo -TaskName "kairn-veille"
Write-Host "Tâche « kairn-veille » créée, prochaine exécution : $($info.NextRunTime)"

# Essai à blanc, sans session, puis nettoyage.
$avant = Get-Date
Register-ScheduledTask -TaskName "kairn-veille-essai" -Force `
  -Action (New-ScheduledTaskAction -Execute $script -Argument "--dry-run" -WorkingDirectory $racine) `
  -Principal $principal -Settings $reglages | Out-Null
Start-ScheduledTask -TaskName "kairn-veille-essai"
do { Start-Sleep -Seconds 3 } while ((Get-ScheduledTask -TaskName "kairn-veille-essai").State -eq "Running")
$resultat = (Get-ScheduledTaskInfo -TaskName "kairn-veille-essai").LastTaskResult
Unregister-ScheduledTask -TaskName "kairn-veille-essai" -Confirm:$false

$journal = Get-ChildItem (Join-Path $racine "donnees\journaux") -Filter *.log |
  Where-Object LastWriteTime -ge $avant | Sort-Object LastWriteTime | Select-Object -Last 1
Write-Host "`nEssai à blanc sans session : code de sortie $resultat"
if ($journal) { Get-Content $journal.FullName -Encoding UTF8 } else { Write-Host "Aucun journal produit." }
