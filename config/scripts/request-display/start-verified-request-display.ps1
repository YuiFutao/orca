param([Parameter(Mandatory=$true)][string]$CandidateManifest, [switch]$VerifyOnly)
$ErrorActionPreference = 'Stop'
$manifestPath = (Resolve-Path -LiteralPath $CandidateManifest).Path
$manifest = Get-Content -Raw -Encoding utf8 -LiteralPath $manifestPath | ConvertFrom-Json
$application = (Resolve-Path -LiteralPath $manifest.application).Path
$resources = Join-Path $application 'resources'
$archive = Join-Path $resources 'app.asar'
if ($manifest.revision -ne '2026-12-12.v1') { throw 'This candidate does not identify the request-display repair.' }
if ((Get-FileHash -Algorithm SHA256 -LiteralPath $archive).Hash.ToLowerInvariant() -ne $manifest.archiveSha256) { throw 'Application archive changed. Do not report the repair as active.' }
if ((Get-FileHash -Algorithm SHA256 -LiteralPath $manifest.executable).Hash.ToLowerInvariant() -ne $manifest.executableSha256) { throw 'Application executable changed.' }
foreach ($entry in $manifest.files.PSObject.Properties) {
  $file = [IO.Path]::GetFullPath((Join-Path $resources $entry.Name))
  if (-not $file.StartsWith($resources + [IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)) { throw 'Manifest path escaped the application resources.' }
  if ((Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash.ToLowerInvariant() -ne $entry.Value) { throw ('Application bundle changed: ' + $entry.Name) }
}
if ($VerifyOnly) { Write-Output ('Verified candidate for ' + $manifest.sourceCommit + '; no application was started.'); return }
$candidateCli = Join-Path $resources 'bin/orca.exe'
$ErrorActionPreference = 'Continue'
$statusJson = & $candidateCli status --json 2>$null
$statusExit = $LASTEXITCODE
$ErrorActionPreference = 'Stop'
if ($statusExit -eq 0) {
  $status = ($statusJson -join [Environment]::NewLine) | ConvertFrom-Json
  if ($status.result.app.running) { throw 'Exit the existing Orca normally before switching. This launcher never closes it or its sessions.' }
}
if (Get-Process -Name Orca -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 }) { throw 'An Orca window is still open. Close it normally before switching.' }
Write-Output ('Verified source commit ' + $manifest.sourceCommit + '; screen verification remains pending.')
Start-Process -FilePath $manifest.executable -WorkingDirectory $application -WindowStyle Hidden
