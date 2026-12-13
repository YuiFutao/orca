param(
  [Parameter(Mandatory=$true)][string]$CandidateManifest,
  [Parameter(Mandatory=$true)][string]$Destination
)
$ErrorActionPreference = 'Stop'
$manifestPath = (Resolve-Path -LiteralPath $CandidateManifest).Path
$manifest = Get-Content -Raw -Encoding utf8 -LiteralPath $manifestPath | ConvertFrom-Json
$verifier = Join-Path $PSScriptRoot 'start-verified-request-display.ps1'
& $verifier -CandidateManifest $manifestPath -VerifyOnly
if (Test-Path -LiteralPath $Destination) { throw 'Choose a new release directory; existing releases are never overwritten.' }
$release = [IO.Path]::GetFullPath($Destination)
New-Item -ItemType Directory -Path $release | Out-Null
$application = Join-Path $release 'application'
Copy-Item -LiteralPath $manifest.application -Destination $application -Recurse
$manifest.application = $application
$manifest.executable = Join-Path $application 'Orca.exe'
$savedManifest = Join-Path $release 'candidate.json'
$manifest | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath $savedManifest -Encoding utf8
Copy-Item -LiteralPath $verifier -Destination (Join-Path $release 'start-verified-request-display.ps1')
$receipt = Join-Path (Split-Path -Parent $manifestPath) 'validation.json'
if (Test-Path -LiteralPath $receipt) {
  Copy-Item -LiteralPath $receipt -Destination (Join-Path $release 'validation.json')
}
@'
@echo off
powershell.exe -NoLogo -NoProfile -File "%~dp0start-verified-request-display.ps1" -CandidateManifest "%~dp0candidate.json"
if errorlevel 1 pause
'@ | Set-Content -LiteralPath (Join-Path $release 'Start-Orca-Verified.cmd') -Encoding ascii
& (Join-Path $release 'start-verified-request-display.ps1') -CandidateManifest $savedManifest -VerifyOnly
Write-Output ('Preserved candidate at ' + $release + '; no application, shortcut or active release was changed.')
