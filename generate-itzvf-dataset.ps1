# ============================================================
# generate-itzvf-dataset.ps1
# Génère var testDataGZ depuis dataset-gra-itzvfvf.csv
# Format CSV (tab-séparé) :
#   isSystem | id_machine | machine_state | port | rack | rack_type_id | sizeU | datacenter
# rack_type_id a le préfixe EU (ex: EU1819) -> strip EU pour le mapping
# ============================================================

$csvPath     = "c:\Users\aamartin\Documents\VibeCode U VIZ\data\dataset-gra-itzvfvf.csv"
$mappingPath = "c:\Users\aamartin\Documents\VibeCode U VIZ\mapping-network-u.json"
$outputJs    = "c:\Users\aamartin\Documents\VibeCode U VIZ\data\itzvf-dataset.js"

# ============================================================
# Lire le JSON de mapping
# ============================================================
Write-Host "Lecture mapping-network-u.json..."
$mappingRaw = Get-Content $mappingPath -Raw | ConvertFrom-Json
$mappings   = $mappingRaw.mappings

# Construire un index typeId (numérique, sans EU) -> mapping
$typeToMapping = @{}
foreach ($m in $mappings) {
    if ($m.status -eq 'incomplete') { continue }
    foreach ($tid in $m.racktypes) {
        $typeToMapping[$tid] = $m
    }
}
Write-Host "Types connus dans le JSON: $($typeToMapping.Count)"

# ============================================================
# Déduire capacityU depuis le mapping
# ============================================================
function Get-RackMeta {
    param([string]$typeId)  # typeId sans préfixe EU
    $m = $typeToMapping[$typeId]
    if (-not $m) { return $null }

    $cap  = if ($m.port_count) { [int]$m.port_count } else { 48 }
    $half = ($m.cabling_type -eq 'eth_slash3_7to30_96ports')

    # Table d'alias : rack_type_id -> nom canonique dans rack-types.js
    $typeAliases = @{
        '56'   = 'TYPE_12U_CISCO_56'
        '1769' = 'TYPE_24U_CISCO_1769'
        '174'  = 'TYPE_24U_SLASH2_174'
        '1819' = 'TYPE_32U_CISCO_E2'
        '1946' = 'TYPE_36U_CISCO_1946'
        '220'  = 'TYPE_48U_220'
        '225'  = 'TYPE_48U_225'
        '252'  = 'TYPE_48U_252'
        '98'   = 'TYPE_48U_98'
    }
    $typeName = if ($typeAliases.ContainsKey($typeId)) { $typeAliases[$typeId] } else { "TYPE_${cap}U_${typeId}" }

    return @{ type=$typeName; cap=$cap; half=$half; cabling=$m.cabling_type }
}

# ============================================================
# Port -> U (même logique que generate-all-dataset.ps1)
# ============================================================
function Get-UFromPort {
    param([string]$port, [string]$typeId)

    $m = $typeToMapping[$typeId]
    if (-not $m) { return $null }

    $ct = $m.cabling_type

    switch ($ct) {
        'flat_48' {
            if ($port -match '^(\d+)$') { return [int]$Matches[1] }
            return $null
        }
        'slash2_flat_48' {
            if ($port -match '^1/(\d+)$') { return [int]$Matches[1] }
            if ($port -match '^(\d+)$')   { return [int]$Matches[1] }
            return $null
        }
        'slash2_3to14_48ports' {
            if ($port -match '^(\d+)/(\d+)$') { return ([int]$Matches[1] - 3) * 4 + [int]$Matches[2] }
            return $null
        }
        'slash2_3to14_24ports_odd' {
            if ($port -match '^(\d+)/(\d+)$') {
                $idx = if ([int]$Matches[2] -eq 1) { 1 } else { 2 }
                return ([int]$Matches[1] - 3) * 2 + $idx
            }
            return $null
        }
        'slash2_3to26_48ports_odd' {
            if ($port -match '^(\d+)/(\d+)$') {
                $idx = if ([int]$Matches[2] -eq 1) { 1 } else { 2 }
                return ([int]$Matches[1] - 3) * 2 + $idx
            }
            return $null
        }
        'slash2_1to24_48ports_odd' {
            if ($port -match '^(\d+)/(\d+)$') {
                $idx = if ([int]$Matches[2] -eq 1) { 1 } else { 2 }
                return ([int]$Matches[1] - 1) * 2 + $idx
            }
            return $null
        }
        'slash2_15to26_48ports' {
            if ($port -match '^(\d+)/(\d+)$') { return ([int]$Matches[1] - 15) * 4 + [int]$Matches[2] }
            return $null
        }
        'slash2_1to28_2u_servers' {
            if ($port -match '^(\d+)/1$') {
                $sl = [int]$Matches[1]
                if ($sl -ge 1 -and $sl -le 24) { return ($sl - 1) * 2 + 1 }
            }
            return $null
        }
        'eth_slash2_12to19_32ports' {
            if ($port -match '^Ethernet(\d+)/(\d+)$') { return ([int]$Matches[1] - 12) * 4 + [int]$Matches[2] }
            return $null
        }
        'eth_slash2_12to20_36ports' {
            if ($port -match '^Ethernet(\d+)/(\d+)$') { return ([int]$Matches[1] - 12) * 4 + [int]$Matches[2] }
            return $null
        }
        'eth_slash2_15to20_24ports' {
            if ($port -match '^Ethernet(\d+)/(\d+)$') { return ([int]$Matches[1] - 15) * 4 + [int]$Matches[2] }
            return $null
        }
        'eth_slash2_15to26_48ports' {
            if ($port -match '^Ethernet(\d+)/(\d+)$') { return ([int]$Matches[1] - 15) * 4 + [int]$Matches[2] }
            return $null
        }
        'eth_slash2_15to26_36ports_sub123' {
            if ($port -match '^Ethernet(\d+)/(\d+)$') { return ([int]$Matches[1] - 15) * 3 + [int]$Matches[2] }
            return $null
        }
        'eth_slash2_16to26_44ports' {
            if ($port -match '^Ethernet(\d+)/(\d+)$') { return ([int]$Matches[1] - 16) * 4 + [int]$Matches[2] }
            return $null
        }
        'eth_slash3_7to30_96ports' {
            if ($port -match '^(?:Ethernet)?1/(\d+)/(\d+)$') { return ([int]$Matches[1] - 7) * 4 + [int]$Matches[2] }
            return $null
        }
        'eth_slash2_3to26_48ports_odd' {
            if ($port -match '^Ethernet(\d+)/(\d+)$') {
                $idx = if ([int]$Matches[2] -eq 1) { 1 } else { 2 }
                return ([int]$Matches[1] - 3) * 2 + $idx
            }
            return $null
        }
        'chassis_sw1n' {
            if ($port -match '^\d+/1/(\d+)$') { return [int]$Matches[1] }
            return $null
        }
        default {
            if ($port -match '^\d+/1/(\d+)$') { return [int]$Matches[1] }
            if ($port -match '^(\d+)/(\d+)$') {
                $sl = [int]$Matches[1]; $su = [int]$Matches[2]
                if ($sl -eq 1 -and $su -ge 1 -and $su -le 96) { return $su }
                return $su
            }
            if ($port -match '^(\d+)$') { return [int]$Matches[1] }
            return $null
        }
    }
}

# ============================================================
# Types chassis (SW/1/N) non couverts par JSON
# ============================================================
$chassisTypes = @(
    '5','8','15','16','21','25','26','39','46','47','52','53','60','75','80','91',
    '97','101','103','108','125','131','147','158','162','166','177','182','191',
    '214','220','225','231','242','244','265','279','283','294'
)
foreach ($tid in $chassisTypes) {
    if (-not $typeToMapping.ContainsKey($tid)) {
        $typeToMapping[$tid] = @{
            cabling_type = 'chassis_sw1n'
            port_count   = 48
            racktypes    = @($tid)
        }
    }
}

# ============================================================
# sizeU -> heightU + flags
# ============================================================
function Get-ServerSize {
    param([string]$uSize)
    switch ($uSize) {
        '0.25U' { return @{ h=1; slim=$false } }
        '0.5U'  { return @{ h=1; slim=$true  } }
        '1U'    { return @{ h=1; slim=$false } }
        '1UXL'  { return @{ h=1; slim=$false } }
        '2U'    { return @{ h=2; slim=$false } }
        '3U'    { return @{ h=3; slim=$false } }
        '4U'    { return @{ h=4; slim=$false } }
        '5U'    { return @{ h=5; slim=$false } }
        default { return @{ h=1; slim=$false } }
    }
}

# ============================================================
# Lecture CSV (tab-séparé)
# ============================================================
Write-Host "Lecture CSV $csvPath..."
$csv = Import-Csv $csvPath -Delimiter "`t"
# Nettoyer les guillemets parasites dans les valeurs
$csv | ForEach-Object {
    $row = $_
    $row.PSObject.Properties | ForEach-Object {
        $_.Value = ($_.Value -replace '"', '').Trim()
    }
}
Write-Host "Total lignes: $($csv.Count)"

# ============================================================
# Normaliser le rack_type_id : retirer le préfixe EU
# Normaliser le rack : majuscules
# ============================================================
$csv | ForEach-Object {
    $_.rack_type_id = $_.rack_type_id -replace '^EU', ''
    $_.rack         = $_.rack.ToUpper()
}

# ============================================================
# Extraire la "salle" depuis le rack name
# Ex: GRA0310B02A -> salle=GRA0310, zone=GRA03
# On prend les 7 premiers caractères pour la salle (dc 5 + hall 2)
# ============================================================
function Get-Salle {
    param([string]$rack)
    if ($rack.Length -ge 7) { return $rack.Substring(0, 7) }
    if ($rack.Length -ge 5) { return $rack.Substring(0, 5) }
    return $rack
}
function Get-Zone {
    param([string]$rack)
    if ($rack.Length -ge 5) { return $rack.Substring(0, 5) }
    return $rack
}

# ============================================================
# Pré-grouper par salle et par rack (hashtables pour perf O(n))
# ============================================================
$bySalle = @{}   # salle -> @{ rackName -> [rows] }
foreach ($row in $csv) {
    $salle = Get-Salle $row.rack
    $rn    = $row.rack
    if (-not $bySalle.ContainsKey($salle)) { $bySalle[$salle] = @{} }
    if (-not $bySalle[$salle].ContainsKey($rn)) { $bySalle[$salle][$rn] = [System.Collections.Generic.List[object]]::new() }
    $bySalle[$salle][$rn].Add($row)
}
$salles = $bySalle.Keys | Sort-Object
Write-Host "Salles trouvées: $($salles.Count)"

# ============================================================
# Priorité des états (même logique que generate-all-dataset.ps1)
# ============================================================
$statePriority = @{
    'delivered'=1; 'connected'=2; 'ready'=3; 'installed'=4;
    'tocustomize'=5; 'toreinstall'=6; 'tobench'=7; 'reserved'=8;
    'benchfailed'=10; 'checkfailed'=11; 'checkparis'=12;
    'recycling'=20; 'recycled'=21; 'recyclingfailed'=22;
    'blocked'=30; 'hacked'=31; 'discoveryfailed'=32; 'unknown'=99
}

# ============================================================
# Main : build dataset
# ============================================================
$lines        = [System.Collections.Generic.List[string]]::new()
$totalSrvAll  = 0
$totalSkipAll = 0
$totalUnknown = 0
$q            = '"'

$lines.Add('var testDataGZ = [')

$dcIdx   = 0
$dcTotal = $salles.Count

foreach ($salle in $salles) {
    $zone      = Get-Zone $salle
    $salleId   = "dc-$($salle.ToLower())"
    $salleName = "DC $salle"
    $location  = "$zone - $salle"
    $dcComma   = if ($dcIdx -lt ($dcTotal - 1)) { ',' } else { '' }

    $rackMap   = $bySalle[$salle]
    $rackNames = $rackMap.Keys | Sort-Object

    # Normaliser l'ID DC : GRA0310 -> dc-g310, ITZVF01 -> dc-itzvf01
    if ($salle -match '^GRA0(\d+)$') {
        $salleId = "dc-g$($Matches[1])"
    } else {
        $salleId = "dc-$($salle.ToLower())"
    }

    $lines.Add('  {')
    $lines.Add("    id:${q}$salleId${q},")
    $lines.Add("    name:${q}$salleName${q},")
    $lines.Add("    location:${q}$location${q},")
    $lines.Add("    zone:${q}$zone${q},")
    $lines.Add("    sousZone:${q}$salle${q},")
    $lines.Add('    pue:1.4,')
    $lines.Add('    cooling:"Air froid",')
    $lines.Add('    racks:[')

    $rackIdx = 0

    foreach ($rn in $rackNames) {
        $rows   = $rackMap[$rn]
        $typeId = ($rows[0]).rack_type_id
        $meta   = Get-RackMeta -typeId $typeId
        $rackComma = if ($rackIdx -lt ($rackNames.Count - 1)) { ',' } else { '' }

        if (-not $meta) {
            $totalUnknown++
            Write-Warning "rack_type_id inconnu: '$typeId' pour rack $rn"
            $unmappedSrvs = [System.Collections.Generic.List[string]]::new()
            $portSeen2 = @{}
            foreach ($row in $rows) {
                if (-not $portSeen2.ContainsKey($row.port)) {
                    $portSeen2[$row.port] = $true
                    $sid      = "srv-$($row.id_machine)"
                    $snm      = $row.id_machine
                    $portStr  = $row.port -replace "'","\\'"
                    $stateStr = if ($row.machine_state) { $row.machine_state -replace "'","\\'" } else { 'unknown' }
                    $unmappedSrvs.Add("{id:${q}$sid${q},name:${q}$snm${q},port:${q}$portStr${q},state:${q}$stateStr${q}}")
                }
            }
            $lines.Add('      {')
            $lines.Add("        id:${q}$rn${q},")
            $lines.Add("        name:${q}$rn${q},")
            $lines.Add("        rackType:${q}TYPE_UNKNOWN_EU${typeId}${q},")
            $lines.Add('        unmapped:true,')
            $lines.Add('        servers:[')
            $srvCnt2 = $unmappedSrvs.Count
            for ($si2 = 0; $si2 -lt $srvCnt2; $si2++) {
                $sc2 = if ($si2 -lt ($srvCnt2 - 1)) { ',' } else { '' }
                $lines.Add("          $($unmappedSrvs[$si2])$sc2")
            }
            $lines.Add('        ],')
            $lines.Add('        blocked:[],')
            $lines.Add('        reserved:[]')
            $lines.Add("      }$rackComma")
            $rackIdx++
            continue
        }

        $rackType = $meta.type

        # ── Dédupliquer par port (prioriser les états les plus actifs) ──
        $rowsByPort = @{}
        foreach ($row in $rows) {
            $pk = $row.port
            if (-not $rowsByPort.ContainsKey($pk)) {
                $rowsByPort[$pk] = $row
            } else {
                $curPrio = if ($statePriority.ContainsKey($row.machine_state)) { $statePriority[$row.machine_state] } else { 50 }
                $oldPrio = if ($statePriority.ContainsKey($rowsByPort[$pk].machine_state)) { $statePriority[$rowsByPort[$pk].machine_state] } else { 50 }
                if ($curPrio -lt $oldPrio) { $rowsByPort[$pk] = $row }
            }
        }
        $dedupRows = $rowsByPort.Values

        # ── Taille majority pour ce type de rack ──
        $szCounts = @{}
        foreach ($row in $rows) {
            $us = if ($row.sizeU) { $row.sizeU.Trim() } else { '1U' }
            if (-not $szCounts.ContainsKey($us)) { $szCounts[$us] = 0 }
            $szCounts[$us]++
        }
        $dominantSizeU = '1U'
        $bestCnt = 0
        foreach ($kv in $szCounts.GetEnumerator()) {
            if ($kv.Value -gt $bestCnt) { $dominantSizeU = $kv.Key; $bestCnt = $kv.Value }
        }
        $szRef = Get-ServerSize -uSize $dominantSizeU
        $rackHeightU = $szRef.h

        # ── Pour racks multi-U flat : port = rang, pas U direct ──
        $portToRankU = @{}
        if ($rackHeightU -gt 1 -and ($meta.cabling -eq 'flat_48' -or $meta.cabling -eq 'slash2_flat_48')) {
            $portNums = @()
            foreach ($row in $dedupRows) {
                $pn = $null
                if ($row.port -match '^1/(\d+)$') { $pn = [int]$Matches[1] }
                elseif ($row.port -match '^(\d+)$') { $pn = [int]$Matches[1] }
                if ($null -ne $pn) { $portNums += $pn }
            }
            $portNumsSorted = $portNums | Sort-Object -Unique
            $rank = 1
            foreach ($pn in $portNumsSorted) {
                $portToRankU["$pn"] = ($rank - 1) * $rackHeightU + 1
                $rank++
            }
        }

        # ── Calculer capU ──
        $maxObservedU = 0
        foreach ($row in $dedupRows) {
            $v = $null
            if ($portToRankU.Count -gt 0) {
                $pn = $null
                if ($row.port -match '^1/(\d+)$') { $pn = $Matches[1] }
                elseif ($row.port -match '^(\d+)$') { $pn = $Matches[1] }
                if ($pn -and $portToRankU.ContainsKey($pn)) { $v = $portToRankU[$pn] }
            }
            if ($null -eq $v) { $v = Get-UFromPort -port $row.port -typeId $typeId }
            if ($null -ne $v -and $v -gt $maxObservedU) { $maxObservedU = $v }
        }
        $maxEnd = if ($rackHeightU -gt 1 -and $maxObservedU -gt 0) { $maxObservedU + $rackHeightU - 1 } else { $maxObservedU }
        $capU   = [math]::Max($meta.cap, $(if ($maxEnd -gt 0) { $maxEnd } else { 0 }))

        $seenU        = @{}
        $srvList      = [System.Collections.Generic.List[object]]::new()
        $unplacedList = [System.Collections.Generic.List[object]]::new()
        $skipped      = 0

        foreach ($row in $dedupRows) {
            $uSizeVal = if ($row.sizeU) { $row.sizeU.Trim() } else { $dominantSizeU }
            $sz       = Get-ServerSize -uSize $uSizeVal

            $uVal = $null
            if ($portToRankU.Count -gt 0) {
                $pn = $null
                if ($row.port -match '^1/(\d+)$') { $pn = $Matches[1] }
                elseif ($row.port -match '^(\d+)$') { $pn = $Matches[1] }
                if ($pn -and $portToRankU.ContainsKey($pn)) { $uVal = $portToRankU[$pn] }
            }
            if ($null -eq $uVal) { $uVal = Get-UFromPort -port $row.port -typeId $typeId }

            $sid       = "srv-$($row.id_machine)"
            $snm       = $row.id_machine
            $portStr   = $row.port -replace "'","\\'"
            $stateStr  = if ($row.machine_state) { $row.machine_state -replace "'","\\'" } else { 'unknown' }
            $isKey     = ($row.machine_state -eq 'delivered' -or $row.machine_state -eq 'connected')

            if ($null -eq $uVal -or $uVal -le 0 -or $uVal -gt $capU) {
                if ($isKey) {
                    $unplacedList.Add([pscustomobject]@{
                        line = "{id:${q}$sid${q},name:${q}$snm${q},port:${q}$portStr${q},state:${q}$stateStr${q}}"
                    })
                } else { $skipped++ }
                continue
            }
            if ($seenU.ContainsKey("$uVal")) {
                if ($isKey) {
                    $unplacedList.Add([pscustomobject]@{
                        line = "{id:${q}$sid${q},name:${q}$snm${q},port:${q}$portStr${q},state:${q}$stateStr${q}}"
                    })
                } else { $skipped++ }
                continue
            }
            $seenU["$uVal"] = $true

            $slimPart = if ($sz.slim) { ',slimHalfU:true' } else { '' }
            $srvList.Add([pscustomobject]@{
                uVal = $uVal
                line = "{id:${q}$sid${q},name:${q}$snm${q},uStart:$uVal,heightU:$($sz.h),port:${q}$portStr${q},state:${q}$stateStr${q}$slimPart}"
            })
        }

        $serversSorted = $srvList | Sort-Object uVal
        $totalSkipAll += $skipped
        $totalSrvAll  += $serversSorted.Count

        # ── Normalisation U pour baies verticales (B-racks U25-48 → U1-24) ──
        # Les types 1857/1858/1946/1948 ont capacityU=24 dans rack-types.js.
        # Si le minimum U observé est > 24, c'est un B-rack : on soustrait 24 pour affichage.
        $verticalRackTypes = @('1857','1858','1946','1948')
        if ($verticalRackTypes -contains $typeId -and $serversSorted.Count -gt 0) {
            $minObsU = ($serversSorted | Measure-Object -Property uVal -Minimum).Minimum
            if ($minObsU -gt 24) {
                $normalizedList = [System.Collections.Generic.List[object]]::new()
                foreach ($srvObj in $serversSorted) {
                    $nu = $srvObj.uVal - 24
                    $newLine = $srvObj.line -replace 'uStart:\d+', "uStart:$nu"
                    $normalizedList.Add([pscustomobject]@{ uVal = $nu; line = $newLine })
                }
                $serversSorted = $normalizedList | Sort-Object uVal
            }
        }

        $lines.Add('      {')
        $lines.Add("        id:${q}$rn${q},")
        $lines.Add("        name:${q}$rn${q},")
        $lines.Add("        rackType:${q}$rackType${q},")
        $lines.Add('        servers:[')
        $srvCnt = $serversSorted.Count
        $si = 0
        foreach ($srvObj in $serversSorted) {
            $sc = if ($si -lt ($srvCnt - 1)) { ',' } else { '' }
            $lines.Add("          $($srvObj.line)$sc")
            $si++
        }
        $lines.Add('        ],')
        if ($unplacedList.Count -gt 0) {
            $lines.Add('        unplaced:[')
            $upi = 0
            foreach ($upObj in $unplacedList) {
                $upc = if ($upi -lt ($unplacedList.Count - 1)) { ',' } else { '' }
                $lines.Add("          $($upObj.line)$upc")
                $upi++
            }
            $lines.Add('        ],')
            $totalSrvAll += $unplacedList.Count
        }
        $lines.Add('        blocked:[],')
        $lines.Add('        reserved:[]')
        $lines.Add("      }$rackComma")
        $rackIdx++
    }

    $lines.Add('    ]')
    $lines.Add("  }$dcComma")
    $dcIdx++
}

$lines.Add('];')

$content = $lines -join "`r`n"
[System.IO.File]::WriteAllText($outputJs, $content, [System.Text.Encoding]::UTF8)

Write-Host ""
Write-Host "============================================"
Write-Host "Fichier généré : $outputJs"
Write-Host "Serveurs placés : $totalSrvAll"
Write-Host "Ports ignorés   : $totalSkipAll"
Write-Host "Types inconnus  : $totalUnknown racks"
Write-Host "============================================"
