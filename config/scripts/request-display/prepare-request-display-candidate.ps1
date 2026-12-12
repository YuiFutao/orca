param(
  [Parameter(Mandatory=$true)][string]$InstalledDirectory,
  [Parameter(Mandatory=$true)][string]$Destination,
  [Parameter(Mandatory=$true)][string]$PnpmModule,
  [string]$BaseRef = 'v1.4.289'
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'request-display-process.ps1')
$sourceRoot = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
Set-Location -LiteralPath $sourceRoot
$sourceChanges = & git status --porcelain --untracked-files=no
$newSource = & git ls-files --others --exclude-standard src config
if ($sourceChanges -or $newSource) { throw 'Commit source changes before producing a release candidate.' }
$sourceCommit = (& git rev-parse HEAD).Trim()
$nodeProgram = (Get-Command node).Source
$pnpmProgram = (Resolve-Path -LiteralPath $PnpmModule).Path
$taskBin = Join-Path $sourceRoot '.cache/request-display-bin'
New-Item -ItemType Directory -Force -Path $taskBin | Out-Null
Set-Content -LiteralPath (Join-Path $taskBin 'pnpm.cmd') -Encoding ascii -Value ('@"{0}" "{1}" %*' -f $nodeProgram,$pnpmProgram)
$env:PATH = $taskBin + ';' + $env:PATH
$env:ORCA_BACKGROUND_LAUNCH = '1'
Invoke-RequestDisplayProgram -Program $nodeProgram -Arguments @('config/scripts/preflight/changed-checks/check-changed.mjs', ('--base=' + $BaseRef), '--timeout=15') -Failure 'Candidate checks failed; no application was staged.'
Invoke-RequestDisplayProgram -Program $nodeProgram -Arguments @($pnpmProgram, 'run', 'build:cli') -Failure 'CLI build failed; no application was staged.'
Invoke-RequestDisplayProgram -Program $nodeProgram -Arguments @('config/scripts/desktop-build/execution/run-electron-vite-build.mjs') -Failure 'Build failed; no application was staged.'
$proofPath = Join-Path $sourceRoot ('.cache/request-display-validation-' + $sourceCommit + '.json')
@{ sourceCommit = $sourceCommit; sourceTree = (& git rev-parse 'HEAD^{tree}').Trim(); checks = 'passed'; build = 'passed'; baseRef = $BaseRef } | ConvertTo-Json | Set-Content -LiteralPath $proofPath -Encoding utf8
Invoke-RequestDisplayProgram -Program $nodeProgram -Arguments @('config/scripts/request-display/stage-request-display-candidate.mjs', $InstalledDirectory, $Destination, $sourceCommit, $proofPath) -Failure 'Candidate staging failed; the installed application was not changed.'
