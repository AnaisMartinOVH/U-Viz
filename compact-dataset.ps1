<#
.SYNOPSIS
  Converts dataset.js (verbose) to dataset.json (compact tabular format)
.DESCRIPTION
  Reads the existing testDataGZ structure and produces a compact JSON
  with 3 flat arrays: dcs, racks, srvs.
  Target: ~75% size reduction.
#>
param(
    [string]$InputFile  = (Join-Path $PSScriptRoot "data\dataset.js"),
    [string]$OutputFile = (Join-Path $PSScriptRoot "data\dataset.json")
)

$ErrorActionPreference = "Stop"
Write-Host "Reading $InputFile ..."

$raw = Get-Content $InputFile -Raw -Encoding UTF8

# Strip "var testDataGZ = " prefix and trailing ";" to get valid JSON-ish
$json = $raw -replace '^\s*var\s+testDataGZ\s*=\s*', '' `
             -replace ';\s*$', ''

# The data uses unquoted keys and JS syntax - convert to valid JSON
# Add quotes around unquoted keys
$json = $json -replace '(?m)(\b)(id|name|location|zone|sousZone|pue|cooling|racks|rackType|servers|uStart|heightU|port|state|slimHalfU|blocked|reserved):', '"$2":'
# true/false are already valid JSON

Write-Host "Parsing JSON ..."
$data = $json | ConvertFrom-Json

# State encoding table
$stateMap = @{
    "delivered"       = 0
    "recycled"        = 1
    "checkfailed"     = 2
    "reserved"        = 3
    "blocked"         = 4
    "connected"       = 5
    "recyclingfailed" = 6
    "benchfailed"     = 7
    "hacked"          = 8
    "discoveryfailed" = 9
    "recycling"       = 10
    "tocustomize"     = 11
    "toreinstall"     = 12
    "tobench"         = 13
    "installed"       = 14
    "checkparis"      = 15
}

# Build compact arrays
$dcs = [System.Collections.ArrayList]::new()
$racks = [System.Collections.ArrayList]::new()
$srvs = [System.Collections.ArrayList]::new()

$dcIndex = 0
foreach ($dc in $data) {
    # DC: [id, name, location, zone, sousZone, pue, cooling]
    [void]$dcs.Add(@(
        $dc.id,
        $dc.name,
        ($dc.location -replace '^$', ''),
        $dc.zone,
        $dc.sousZone,
        $dc.pue,
        ($dc.cooling -replace '^$', '')
    ))

    foreach ($rack in $dc.racks) {
        $rackIdx = $racks.Count
        # Rack: [id, dcIndex, rackType]
        [void]$racks.Add(@(
            $rack.id,
            $dcIndex,
            $rack.rackType
        ))

        foreach ($srv in $rack.servers) {
            # Extract numeric ID from "srv-322482" -> 322482
            $numId = $srv.id -replace '^srv-', ''

            $stateCode = $stateMap[$srv.state]
            if ($null -eq $stateCode) {
                Write-Warning "Unknown state: $($srv.state) for server $($srv.id)"
                $stateCode = 0
            }

            # Flags byte: state (0-15) in lower 4 bits, slimHalfU in bit 4
            $flags = $stateCode
            if ($srv.slimHalfU -eq $true) {
                $flags = $flags -bor 16
            }

            # Server: [numId, rackIndex, uStart, heightU, port, flags]
            # heightU: default is 1 (94% of servers), omit if 1 -> use 0 to mean "1"
            $h = if ($srv.heightU -eq 1) { 0 } else { $srv.heightU }

            # numId peut être numérique ou alphanumérique (ex: EU1397318)
            $numIdVal = if ($numId -match '^\d+$') { [int]$numId } else { $numId }

            [void]$srvs.Add(@(
                $numIdVal,
                $rackIdx,
                $srv.uStart,
                $h,
                $srv.port,
                $flags
            ))
        }
    }
    $dcIndex++
}

# Build output object
$output = [ordered]@{
    # State lookup table (index -> name)
    states = @("delivered","recycled","checkfailed","reserved","blocked",
               "connected","recyclingfailed","benchfailed","hacked",
               "discoveryfailed","recycling","tocustomize","toreinstall",
               "tobench","installed","checkparis")
    # DC columns: id, name, location, zone, sousZone, pue, cooling
    dcs = $dcs
    # Rack columns: id, dcIndex, rackType
    racks = $racks
    # Server columns: numId, rackIndex, uStart, heightU(0=1U), port, flags
    srvs = $srvs
}

Write-Host "Writing $OutputFile ..."
$jsonOut = $output | ConvertTo-Json -Depth 4 -Compress
[System.IO.File]::WriteAllText($OutputFile, $jsonOut, [System.Text.Encoding]::UTF8)

$origSize = (Get-Item $InputFile).Length
$newSize  = (Get-Item $OutputFile).Length
$pct = [math]::Round((1 - $newSize/$origSize) * 100, 1)

Write-Host ""
Write-Host "Original:  $([math]::Round($origSize/1MB,2)) MB ($InputFile)"
Write-Host "Compact:   $([math]::Round($newSize/1MB,2)) MB ($OutputFile)"
Write-Host "Reduction: $pct%"
Write-Host ""
Write-Host "DCs: $($dcs.Count) | Racks: $($racks.Count) | Servers: $($srvs.Count)"
