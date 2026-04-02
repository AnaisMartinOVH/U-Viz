param(
    [switch]$BuildOnly
)

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$dist = Join-Path $root "dist"

# Clean dist/
if (Test-Path $dist) { Remove-Item $dist -Recurse -Force }
New-Item $dist -ItemType Directory | Out-Null

# Files to deploy
$files = @(
    "index.html"
    "mapping.html"
    "css/style.css"
    "css/mapping.css"
    "js/csv-parser.js"
    "js/data-loader.js"
    "js/app-state.js"
    "js/filter.js"
    "js/rack-render.js"
    "js/reserve.js"
    "js/audit-store.js"
    "js/page-locate.js"
    "js/page-explore.js"
    "js/page-place.js"
    "js/page-bl.js"
    "js/app-load.js"
    "js/dremio.js"
    "js/app-init.js"
    "js/dataset-loader.js"
    "js/mapping-tool.js"
    "data/rack-types.js"
    "mapping-network-u.json"  # topologie de câblage switch (pas de données serveur)
    # data/bl-data.js       — données sensibles, chargées par l'utilisateur
    # data/dataset.json     — données sensibles, chargées par l'utilisateur
    # data/unknown-racks.json — données sensibles, chargées par l'utilisateur
    # mapping-network-u.json  — données sensibles, chargées par l'utilisateur
)

# Copy each file
foreach ($f in $files) {
    $src = Join-Path $root $f
    $dst = Join-Path $dist $f
    $dstDir = Split-Path $dst -Parent
    if (!(Test-Path $dstDir)) {
        New-Item $dstDir -ItemType Directory -Force | Out-Null
    }
    Copy-Item $src $dst
    Write-Host "  + $f" -ForegroundColor Green
}

# Copy images folder
$imgSrc = Join-Path $root "images"
$imgDst = Join-Path $dist "images"
if (Test-Path $imgSrc) {
    Copy-Item $imgSrc $imgDst -Recurse
    $imgCount = (Get-ChildItem $imgDst -File -Recurse).Count
    Write-Host "  + images/ ($imgCount files)" -ForegroundColor Green
}

$totalFiles = (Get-ChildItem $dist -File -Recurse).Count
Write-Host ""
Write-Host "dist/ ready - $totalFiles files" -ForegroundColor Cyan

if ($BuildOnly) {
    Write-Host "Build only - skipping push." -ForegroundColor Yellow
    exit 0
}

# Copy .lwid.json into dist/ if it exists (subsequent pushes)
$lwidJson = Join-Path $root ".lwid.json"
$lwidDist = Join-Path $dist ".lwid.json"
if (Test-Path $lwidJson) {
    Copy-Item $lwidJson $lwidDist
}

$lwidExe = "C:\Users\aamartin\AppData\Local\lwid\lwid.exe"

Write-Host ""
Write-Host "Pushing to lookwhatidid.ovh..." -ForegroundColor Cyan
Push-Location $dist
try {
    & $lwidExe push -f -y

    # Save .lwid.json back to project root after first push
    $lwidDistAfter = Join-Path $dist ".lwid.json"
    if ((Test-Path $lwidDistAfter) -and !(Test-Path $lwidJson)) {
        Copy-Item $lwidDistAfter $lwidJson
        Write-Host ""
        Write-Host ".lwid.json saved to project root - DO NOT share this file!" -ForegroundColor Yellow
    }
}
finally {
    Pop-Location
}

Write-Host ""
Write-Host "Deploy complete!" -ForegroundColor Green
Write-Host "View URL: https://lookwhatidid.ovh/p/gzfzbHA_ZVRn#OGwd05ERT8Ml5Yq6ViSrPln6_Fae8h3s7LFeadeoJAc" -ForegroundColor Cyan
