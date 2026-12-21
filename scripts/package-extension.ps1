$ErrorActionPreference = 'Stop'

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$package = Get-Content -Raw (Join-Path $projectRoot 'package.json') | ConvertFrom-Json
$outputDirectory = Join-Path $projectRoot 'artifacts'
$zipPath = Join-Path $outputDirectory "channel-match-$($package.version).zip"

Push-Location $projectRoot
try {
  & npm.cmd run build
  if ($LASTEXITCODE -ne 0) { throw 'The production build failed.' }

  New-Item -ItemType Directory -Path $outputDirectory -Force | Out-Null
  if (Test-Path -LiteralPath $zipPath) { Remove-Item -LiteralPath $zipPath -Force }
  Compress-Archive -Path (Join-Path $projectRoot 'dist\*') -DestinationPath $zipPath -CompressionLevel Optimal

  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $archive = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
  try {
    if (-not ($archive.Entries | Where-Object { $_.FullName -eq 'manifest.json' })) {
      throw 'The package is invalid because manifest.json is not at the ZIP root.'
    }
  } finally {
    $archive.Dispose()
  }

  Write-Output $zipPath
} finally {
  Pop-Location
}
