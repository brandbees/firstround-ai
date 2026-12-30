$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$dump = $args[0]
if (-not $dump) {
  throw "Usage: powershell -File scripts/restore-check.ps1 backups/firstround-YYYYMMDD-HHMMSS.sql"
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
$compose = if ($env:COMPOSE_FILE) { $env:COMPOSE_FILE } else { "docker-compose.yml" }
$checkDb = "firstround_restore_check"

function Invoke-Db([string]$database, [string]$sql) {
  docker compose -f $compose exec -T db psql -U $user -d $database -v ON_ERROR_STOP=1 -c $sql
  if ($LASTEXITCODE -ne 0) { throw "psql failed" }
}

try {
  Invoke-Db "postgres" "DROP DATABASE IF EXISTS $checkDb;"
  Invoke-Db "postgres" "CREATE DATABASE $checkDb;"
  docker compose -f $compose cp $dump "db:/tmp/firstround-restore-check.sql"
  if ($LASTEXITCODE -ne 0) { throw "copy dump failed" }
  docker compose -f $compose exec -T db psql -U $user -d $checkDb -v ON_ERROR_STOP=1 -f /tmp/firstround-restore-check.sql | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "restore into check database failed" }

  docker compose -f $compose cp ".\scripts\restore-check-verify.sql" "db:/tmp/firstround-restore-check-verify.sql"
  if ($LASTEXITCODE -ne 0) { throw "copy verify query failed" }
  $counts = @(docker compose -f $compose exec -T db psql -U $user -d $checkDb -tA -f /tmp/firstround-restore-check-verify.sql)
  if ($LASTEXITCODE -ne 0) { throw "verify query failed" }
  $tables = $counts[0].Trim()
  $roles = $counts[1].Trim()
  $sessions = $counts[2].Trim()

  Write-Output "Restore check passed."
  Write-Output "Tables: $tables"
  Write-Output "Roles: $roles"
  Write-Output "Interview sessions: $sessions"
  Write-Output "Live database was not changed."
}
finally {
  docker compose -f $compose exec -T db psql -U $user -d postgres -c "DROP DATABASE IF EXISTS $checkDb;" | Out-Null
  docker compose -f $compose exec -T db rm -f /tmp/firstround-restore-check.sql /tmp/firstround-restore-check-verify.sql | Out-Null
}
