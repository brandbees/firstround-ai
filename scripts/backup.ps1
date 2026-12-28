$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Get-Content ".\.env" | ForEach-Object {
  if ($_ -match "^\s*#" -or $_ -notmatch "=") { return }
  $name, $value = $_.Split("=", 2)
  [Environment]::SetEnvironmentVariable($name.Trim(), $value.Trim(), "Process")
}

$user = if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "firstround" }
$db = if ($env:POSTGRES_DB) { $env:POSTGRES_DB } else { "firstround" }
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
New-Item -ItemType Directory -Force -Path ".\backups" | Out-Null
$out = Join-Path $root "backups\firstround-$stamp.sql"

docker compose exec -T db pg_dump -U $user -d $db --no-owner --format=plain -f /tmp/firstround-backup.sql
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed" }
docker compose cp "db:/tmp/firstround-backup.sql" $out
if ($LASTEXITCODE -ne 0) { throw "copy dump failed" }
docker compose exec -T db rm -f /tmp/firstround-backup.sql | Out-Null

$files = Join-Path $root "backups\firstround-files-$stamp.zip"
if (Test-Path ".\data") {
  Compress-Archive -Path ".\data\*" -DestinationPath $files -Force
}

Get-ChildItem ".\backups\firstround-*.sql" |
  Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-7) } |
  Remove-Item -Force
Get-ChildItem ".\backups\firstround-files-*.zip" |
  Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-7) } |
  Remove-Item -Force

Write-Output "Wrote backups\firstround-$stamp.sql"
