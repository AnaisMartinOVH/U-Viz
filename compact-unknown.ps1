<#
.SYNOPSIS
  Converts unknown-racks.js to unknown-racks.json (compact format)
#>
param(
    [string]$InputFile  = (Join-Path $PSScriptRoot "data\unknown-racks.js"),
    [string]$OutputFile = (Join-Path $PSScriptRoot "data\unknown-racks.json")
)

$ErrorActionPreference = "Stop"
Write-Host "Reading $InputFile ..."
$raw = Get-Content $InputFile -Raw -Encoding UTF8

# Strip comments and var declaration
$json = $raw -replace '//[^\r\n]*', '' `
             -replace '^\s*var\s+unknownRacksData\s*=\s*', '' `
             -replace ';\s*$', ''
# Quote keys
$json = $json -replace '(?m)\b(typeId|rack|servers|id|port):', '"$1":'

$data = $json | ConvertFrom-Json

# Compact format: group by typeId, use flat server arrays [id, port]
# Output: { types: [ [typeId, [ [rackName, [[srvId,port], ...]], ... ] ], ... ] }
# Even more compact: separate arrays
# racks: [typeId, rackName, srvIds, srvPorts]
# where srvIds = "id1,id2,..." and srvPorts = "p1,p2,..."

$entries = [System.Collections.ArrayList]::new()
foreach ($r in $data) {
    $ids   = ($r.servers | ForEach-Object { $_.id }) -join ","
    $ports = ($r.servers | ForEach-Object { $_.port }) -join ","
    [void]$entries.Add(@($r.typeId, $r.rack, $ids, $ports))
}

$output = [ordered]@{
    # Each entry: [typeId, rackName, "id1,id2,...", "port1,port2,..."]
    racks = $entries
}

Write-Host "Writing $OutputFile ..."
$jsonOut = $output | ConvertTo-Json -Depth 3 -Compress
[System.IO.File]::WriteAllText($OutputFile, $jsonOut, [System.Text.Encoding]::UTF8)

$origSize = (Get-Item $InputFile).Length
$newSize  = (Get-Item $OutputFile).Length
$pct = [math]::Round((1 - $newSize/$origSize) * 100, 1)

Write-Host ""
Write-Host "Original:  $([math]::Round($origSize/1MB,2)) MB"
Write-Host "Compact:   $([math]::Round($newSize/1MB,2)) MB"
Write-Host "Reduction: $pct%"
Write-Host "Entries:   $($entries.Count)"
