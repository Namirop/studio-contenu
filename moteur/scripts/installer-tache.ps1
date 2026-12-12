# moteur/scripts/installer-tache.ps1
# Installe la tâche planifiée « studio-quotidien » : `veille.mjs quotidien` chaque matin, sans session ouverte
# (connexion S4U, aucun mot de passe stocké), rattrapée au démarrage suivant si la machine était éteinte.
# À lancer depuis le dossier principal du studio (jamais un worktree), dans un PowerShell administrateur :
# enregistrer une tâche S4U demande les droits d'administration. Relancer le script remplace la tâche.
#
# Avant d'installer, il éprouve la chaîne dans les mêmes conditions : une tâche jetable lance
# `veille.mjs quotidien --essai` (dry-run et un appel claude -p, rien de payant) sans session. Si l'essai échoue,
# la vraie tâche n'est pas installée. Désinstaller : Unregister-ScheduledTask -TaskName "studio-quotidien"

param(
  [datetime]$Premiere = "2026-12-14 08:00"
)

$ErrorActionPreference = "Stop"
$nom = "studio-quotidien"
$moteur = Split-Path -Parent $PSScriptRoot
$studio = Split-Path -Parent $moteur
$script = Join-Path $PSScriptRoot "planifie.cmd"
$journaux = Join-Path $studio "donnees\journaux"

$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) { throw "À lancer dans un PowerShell administrateur." }
if ($studio -like "*\.claude\worktrees\*") { throw "Ce dossier est un worktree : lancer le script du dossier principal du studio." }
if (-not (Test-Path (Join-Path $studio ".env"))) { throw ".env absent de $studio" }

$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType S4U -RunLevel Limited
$reglages = New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable `
  -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Hours 4) -MultipleInstances IgnoreNew

# 1. Essai sans session, puis nettoyage.
Write-Host "Essai sans session (dry-run et claude -p)..."
$essai = "$nom-essai"
$avant = Get-Date
Register-ScheduledTask -TaskName $essai -Force `
  -Action (New-ScheduledTaskAction -Execute $script -Argument "--essai" -WorkingDirectory $moteur) `
  -Principal $principal -Settings $reglages | Out-Null
try {
  Start-ScheduledTask -TaskName $essai
  $limite = (Get-Date).AddMinutes(5)
  do { Start-Sleep -Seconds 3 } while ((Get-ScheduledTask -TaskName $essai).State -eq "Running" -and (Get-Date) -lt $limite)
  $code = (Get-ScheduledTaskInfo -TaskName $essai).LastTaskResult
} finally {
  Unregister-ScheduledTask -TaskName $essai -Confirm:$false
}
$journal = Get-ChildItem $journaux -Filter "quotidien-*.log" -ErrorAction SilentlyContinue |
  Where-Object LastWriteTime -ge $avant | Sort-Object LastWriteTime | Select-Object -Last 1
if ($journal) { Get-Content $journal.FullName -Encoding UTF8 } else { Write-Host "Aucun journal produit." }
if ($code -ne 0 -or -not $journal) { throw "Essai en échec (code $code) : la tâche « $nom » n'est pas installée." }

# 2. La vraie tâche.
Register-ScheduledTask -TaskName $nom -Force `
  -Description "Veille quotidienne du studio de contenu (moteur/veille.mjs quotidien)" `
  -Action (New-ScheduledTaskAction -Execute $script -WorkingDirectory $moteur) `
  -Trigger (New-ScheduledTaskTrigger -Daily -At $Premiere) `
  -Principal $principal -Settings $reglages | Out-Null
$info = Get-ScheduledTaskInfo -TaskName $nom
Write-Host "`nTâche « $nom » installée. Prochain passage : $($info.NextRunTime). Journaux : $journaux"
