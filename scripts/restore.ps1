$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$dump = $args[0]
if (-not $dump) {
  throw "Usage: set CONFIRM_RESTORE=yes, then powershell -File scripts/restore.ps1 backups/firstround-YYYYMMDD-HHMMSS.sql"
}
if ($env:CONFIRM_RESTORE -ne "yes") {
  throw "Refusing to restore. Set CONFIRM_RESTORE=yes after checking the dump with scripts/restore-check.ps1."
}
if (-not (Test-Path $dump)) {
  throw "Dump file not found: $dump"
}

Get-Content ".\.env" | ForEach-Object {
  if ($_ -match "^\s*#" -or $_ -notmatch "=") { return }
  $name, $value = $_.Split("=", 2)
  [Environment]::SetEnvironmentVariable($name.Trim(), $value.Trim(), "Process")
}

$user = if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "firstround" }
$db = if ($env:POSTGRES_DB) { $env:POSTGRES_DB } else { "firstround" }
$compose = if ($env:COMPOSE_FILE) { $env:COMPOSE_FILE } else { "docker-compose.yml" }
$appUrl = if ($env:APP_URL) { $env:APP_URL } else { "" }

if (($appUrl -match "webdock" -or $appUrl -match "^https://") -and $env:CONFIRM_LIVE_RESTORE -ne "yes") {
  throw "Refusing live restore. Set CONFIRM_LIVE_RESTORE=yes only if you intend to replace the live database."
}

powershell -File ".\scripts\backup.ps1"
if ($LASTEXITCODE -ne 0) { throw "safety backup failed" }

docker compose -f $compose cp $dump "db:/tmp/firstround-restore.sql"
if ($LASTEXITCODE -ne 0) { throw "copy dump failed" }
docker compose -f $compose exec -T db psql -U $user -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$db' AND pid <> pg_backend_pid();"
docker compose -f $compose exec -T db psql -U $user -d postgres -c "DROP DATABASE IF EXISTS $db;"
if ($LASTEXITCODE -ne 0) { throw "could not replace database" }
docker compose -f $compose exec -T db psql -U $user -d postgres -c "CREATE DATABASE $db;"
if ($LASTEXITCODE -ne 0) { throw "could not create database" }
docker compose -f $compose exec -T db psql -U $user -d $db -v ON_ERROR_STOP=1 -f /tmp/firstround-restore.sql | Out-Null
if ($LASTEXITCODE -ne 0) { throw "restore failed" }
docker compose -f $compose exec -T db rm -f /tmp/firstround-restore.sql | Out-Null
Write-Output "Restored $dump into $db"
