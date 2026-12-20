# Build standalone Revify Windows app in dist-app/Revify-win32-x64
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$outDir = Join-Path $root 'dist-app\Revify-win32-x64'
$appDir = Join-Path $outDir 'resources\app'

if (Test-Path $outDir) { Remove-Item -Recurse -Force $outDir }
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

# Copy Electron runtime
$electronDist = Join-Path $root 'node_modules\electron\dist'
if (-not (Test-Path (Join-Path $electronDist 'electron.exe'))) {
  throw "Electron runtime missing at $electronDist\electron.exe. Run Electron install/extraction before building."
}
Copy-Item -Path (Join-Path $electronDist '*') -Destination $outDir -Recurse -Force
if (Test-Path (Join-Path $outDir 'electron.exe')) {
  $exePath = Join-Path $outDir 'Revify.exe'
  Rename-Item -Path (Join-Path $outDir 'electron.exe') -NewName 'Revify.exe' -Force
  $icoPath = Join-Path $root 'assets\revify-logo.ico'
  node -e "const { rcedit } = require('rcedit'); (async () => { await rcedit(process.argv[1], { icon: process.argv[2], 'version-string': { ProductName: 'Revify', FileDescription: 'Revify', CompanyName: 'Revify' } }); })().catch(e => { console.error(e); process.exit(1); });" "$exePath" "$icoPath"
  if ($LASTEXITCODE -ne 0) { throw "rcedit failed" }
} else {
  throw "Failed to copy electron.exe into $outDir"
}

# Remove default electron.asar if present and create resources/app
$defaultAsar = Join-Path $outDir 'resources\default_app.asar'
if (Test-Path $defaultAsar) { Remove-Item -Force $defaultAsar }
New-Item -ItemType Directory -Force -Path $appDir | Out-Null

# Stamp version.json with current git commit (UTF-8 without BOM)
$pkgVersion = '1.0.0'
$pkgPath = Join-Path $root 'package.json'
if (Test-Path $pkgPath) {
  try {
    $pkg = Get-Content $pkgPath -Raw | ConvertFrom-Json
    if ($pkg.version) { $pkgVersion = [string]$pkg.version }
  } catch {}
}
$gitCommit = ''
try {
  $gitCommit = (git -C $root rev-parse HEAD 2>$null).Trim()
} catch {}
if ($gitCommit -match '^[0-9a-f]{40}$') {
  $verJson = "{`n  `"version`": `"$pkgVersion`",`n  `"commit`": `"$gitCommit`"`n}`n"
  [System.IO.File]::WriteAllText((Join-Path $root 'version.json'), $verJson, (New-Object System.Text.UTF8Encoding $false))
}

# Copy app source files
$files = @('index.html', 'styles.css', 'script.js', 'main.js', 'preload.js', 'package.json', 'version.json', 'config.json')
foreach ($f in $files) {
  $src = Join-Path $root $f
  if (Test-Path $src) { Copy-Item $src -Destination $appDir -Force }
}
Copy-Item -Path (Join-Path $root 'assets') -Destination (Join-Path $appDir 'assets') -Recurse -Force

# Copy production node_modules (exclude electron dev binary itself)
$nmDest = Join-Path $appDir 'node_modules'
New-Item -ItemType Directory -Force -Path $nmDest | Out-Null
Get-ChildItem (Join-Path $root 'node_modules') -Directory | Where-Object { $_.Name -notin @('electron', '@electron', '.bin') } | ForEach-Object {
  Copy-Item $_.FullName -Destination (Join-Path $nmDest $_.Name) -Recurse -Force
}

Write-Host "Built standalone app at: $outDir"
