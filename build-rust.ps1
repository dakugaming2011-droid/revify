# Build Revify Rust (Tauri v2) desktop app + Inno Setup installer
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$webDist = Join-Path $root 'web-dist'
$tauriDir = Join-Path $root 'src-tauri'

# 1. Stamp version.json with current git commit (UTF-8 without BOM)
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

# 2. Populate web-dist with frontend files + bridge.js
if (Test-Path $webDist) { Remove-Item -Recurse -Force $webDist }
New-Item -ItemType Directory -Force -Path $webDist | Out-Null
foreach ($f in @('styles.css', 'script.js', 'bridge.js', 'version.json')) {
  Copy-Item (Join-Path $root $f) -Destination (Join-Path $webDist $f) -Force
}
Copy-Item (Join-Path $root 'assets') -Destination (Join-Path $webDist 'assets') -Recurse -Force

# Wire bridge.js in place of direct script.js so live-update can swap UI cleanly
$html = [System.IO.File]::ReadAllText((Join-Path $root 'index.html'), [System.Text.Encoding]::UTF8)
$html = $html -replace '<script\s+src="script\.js"\s*>\s*</script>', '<script src="bridge.js"></script>'
[System.IO.File]::WriteAllText((Join-Path $webDist 'index.html'), $html, (New-Object System.Text.UTF8Encoding $false))

# 3. Ensure Tauri icons exist
$iconsDir = Join-Path $tauriDir 'icons'
New-Item -ItemType Directory -Force -Path $iconsDir | Out-Null
Copy-Item (Join-Path $root 'assets\revify-logo.ico') -Destination (Join-Path $iconsDir 'icon.ico') -Force
Copy-Item (Join-Path $root 'assets\revify-logo.png') -Destination (Join-Path $iconsDir 'icon.png') -Force

# 4. Build Rust release binary
Push-Location $tauriDir
try {
  cargo build --release
  if ($LASTEXITCODE -ne 0) { throw "cargo build --release failed" }
} finally {
  Pop-Location
}

$exePath = Join-Path $tauriDir 'target\release\revify.exe'
if (-not (Test-Path $exePath)) { throw "Expected binary missing at $exePath" }
$sizeMb = [math]::Round((Get-Item $exePath).Length / 1MB, 2)
Write-Host "Built Revify Rust binary: $exePath ($sizeMb MB)"
