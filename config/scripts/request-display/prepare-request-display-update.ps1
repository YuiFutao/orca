param(
  [Parameter(Mandatory=$true)][string]$UpstreamRef,
  [Parameter(Mandatory=$true)][string]$Destination,
  [string]$MaintainedCommit = 'HEAD',
  [string]$MaintainedBase = 'v1.4.289'
)
$ErrorActionPreference = 'Stop'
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
  & git worktree add --detach $Destination $updateCommit
  if ($LASTEXITCODE -ne 0) { throw 'Could not create an isolated update worktree.' }
  & git -C $Destination apply --3way $patch
  if ($LASTEXITCODE -ne 0) { throw 'Update conflicts require repair; this candidate is not eligible for switching.' }
  Write-Output ('Applied maintained source to ' + $updateCommit + '. Run checks with --base=' + $UpstreamRef + ', commit, and prepare the candidate against its matching runtime. No application was changed or started.')
} finally {
  if (Test-Path -LiteralPath $patch) { Remove-Item -LiteralPath $patch }
}
