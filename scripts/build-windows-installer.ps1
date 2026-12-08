# Builds the Windows setup (.exe installer) and optional .msi for Alpharouter Desktop.
# Requires: Node.js 20+, Rust stable, Visual Studio Build Tools (MSVC), WebView2 (runtime embedded in installer).
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Desktop = Join-Path $Root "desktop"
$IconSource = Join-Path $Root "frontend\public\icons\icon-512.png"

if (-not (Test-Path $IconSource)) {
    $IconSource = Join-Path $Root "frontend\extension\public\icons\icon-128.png"
}

Push-Location $Desktop
try {
    if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
        throw "Node.js/npm is not on PATH. Install Node 20+ first."
    }
  if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
        throw "Rust/cargo is not on PATH. Install from https://rustup.rs then restart the shell."
    }

    Write-Host "Installing npm dependencies..."
    npm install

    if (Test-Path $IconSource) {
        Write-Host "Generating installer icons from $IconSource ..."
        npx tauri icon $IconSource
    } else {
        Write-Warning "Icon source not found; using existing desktop/src-tauri/icons if present."
    }

    Write-Host "Building Windows installer (NSIS setup + MSI)..."
    npm run tauri:build

    $NsisDir = Join-Path $Desktop "src-tauri\target\release\bundle\nsis"
    $MsiDir = Join-Path $Desktop "src-tauri\target\release\bundle\msi"
    Write-Host ""
    Write-Host "Done. Give end users the NSIS setup (typical double-click install):"
    if (Test-Path $NsisDir) {
        $setup = Get-ChildItem $NsisDir -Filter "*-setup.exe" | Select-Object -First 1
        if ($setup) {
            $dest = Join-Path $Desktop "alpharouterclient.exe"
            Copy-Item $setup.FullName $dest -Force
            Write-Host "  Copied installer to: $dest"
        }
        Get-ChildItem $NsisDir -Filter "*.exe" | ForEach-Object { Write-Host "  $($_.FullName)" }
    }
    if (Test-Path $MsiDir) {
        Write-Host "Optional MSI for IT deployment:"
        Get-ChildItem $MsiDir -Filter "*.msi" | ForEach-Object { Write-Host "  $($_.FullName)" }
    }
}
finally {
    Pop-Location
}