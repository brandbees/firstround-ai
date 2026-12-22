$ErrorActionPreference = "Stop"
$script = Join-Path $PSScriptRoot "backup.ps1"
$task = "FirstRoundAI-NightlyBackup"
$action = "powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$script`""
schtasks /Create /F /TN $task /SC DAILY /ST 02:00 /TR $action | Out-Null
Write-Output "Scheduled $task daily at 02:00"
