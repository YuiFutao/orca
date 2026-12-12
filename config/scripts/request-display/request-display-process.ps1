function Invoke-RequestDisplayProgram {
  param(
    [Parameter(Mandatory=$true)][string]$Program,
    [string[]]$Arguments = @(),
    [Parameter(Mandatory=$true)][string]$Failure
  )
  $ErrorActionPreference = 'Continue'
  & $Program @Arguments 2>&1 | ForEach-Object { Write-Output $_.ToString() }
  if ($LASTEXITCODE -ne 0) { throw ($Failure + ' Exit code: ' + $LASTEXITCODE) }
}
