param(
  [Parameter(Mandatory=$true)][string]$UpstreamRef,
  [Parameter(Mandatory=$true)][string]$Destination,
  [string]$MaintainedCommit = 'HEAD',
  [string]$MaintainedBase = 'v1.4.289'
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'request-display-process.ps1')
$sourceRoot = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
Set-Location -LiteralPath $sourceRoot
if (Test-Path -LiteralPath $Destination) { throw 'Use a new update worktree directory.' }
$fixedCommit = (& git rev-parse ($MaintainedCommit + '^{commit}')).Trim()
$baseCommit = (& git rev-parse ($MaintainedBase + '^{commit}')).Trim()
$updateCommit = (& git rev-parse ($UpstreamRef + '^{commit}')).Trim()
if ($LASTEXITCODE -ne 0) { throw 'Source references are unavailable.' }
$patch = Join-Path $env:TEMP ('orca-request-display-' + [guid]::NewGuid().ToString() + '.patch')
try {
  & git diff --binary --output=$patch $baseCommit $fixedCommit -- src config docs
  if ($LASTEXITCODE -ne 0) { throw 'Could not export the maintained source changes.' }
  Invoke-RequestDisplayProgram -Program (Get-Command git).Source -Arguments @('worktree', 'add', '--detach', $Destination, $updateCommit) -Failure 'Could not create an isolated update worktree.'
  Invoke-RequestDisplayProgram -Program (Get-Command git).Source -Arguments @('-C', $Destination, 'apply', '--3way', $patch) -Failure 'Update conflicts require repair; this candidate is not eligible for switching.'
  Write-Output ('Applied maintained source to ' + $updateCommit + '. Run checks with --base=' + $UpstreamRef + ', commit, and prepare the candidate against its matching runtime. No application was changed or started.')
} finally {
  if (Test-Path -LiteralPath $patch) { Remove-Item -LiteralPath $patch }
}
