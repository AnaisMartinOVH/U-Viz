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
    "mapping-network-u.json"
    "css/style.css"
    "css/mapping.css"
    "js/app-state.js"
    "js/filter.js"
    "js/rack-render.js"
    "js/reserve.js"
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
    "data/bl-data.js"
    "data/dataset.json"
    "data/unknown-racks.json"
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

Write-Host ""
Write-Host "Pushing to lookwhatidid.ovh..." -ForegroundColor Cyan
Push-Location $dist
try {
    if (Test-Path $lwidDist) {
        lwid push
    }
    else {
        lwid push --server https://lookwhatidid.ovh --dir .
    }

    # Save .lwid.json back to project root on first push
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
Write-Host "Run: Push-Location dist; lwid info" -ForegroundColor Gray
