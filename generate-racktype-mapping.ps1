# ============================================================
# generate-racktype-mapping.ps1
# Genere les entrees rackTypePortMapping manquantes pour
# les types du dataset g1234-dataset.js
# Output: inject dans index.html juste avant le }; de rackTypePortMapping
# ============================================================

$mappingPath = "c:\Users\aamartin\Documents\VibeCode U VIZ\mapping-network-u.json"
$datasetPath = "c:\Users\aamartin\Documents\VibeCode U VIZ\g1234-dataset.js"
$outputPath  = "c:\Users\aamartin\Documents\VibeCode U VIZ\new-racktypes.js"

# ── Lire le JSON de mapping ──
$mappingRaw = Get-Content $mappingPath -Raw | ConvertFrom-Json
$mappings   = $mappingRaw.mappings

# Construire index typeId -> mapping
$typeToMapping = @{}
foreach ($m in $mappings) {
    if ($m.status -eq 'incomplete') { continue }
    foreach ($tid in $m.racktypes) {
        $typeToMapping[$tid] = $m
    }
}

# ── Ajouter chassis_sw1n ──
$chassisTypes = @('5','8','15','16','21','25','26','39','46','47','52','53','60','75','80','91',
    '97','101','103','108','125','131','147','158','162','166','177','182','191',
    '214','220','225','231','242','244','265','279','283','294')
foreach ($tid in $chassisTypes) {
    if (-not $typeToMapping.ContainsKey($tid)) {
        $typeToMapping[$tid] = [pscustomobject]@{
            cabling_type = 'chassis_sw1n'
            port_count   = 48
        }
    }
}

# ── Types DEJA definis dans rackTypePortMapping ──
$alreadyDefined = @{
    '1962'=$true; '1774'=$true; '1710'=$true; '1941'=$true; '1819'=$true;
    '1588'=$true; '1771'=$true; '1713'=$true; '1767'=$true; '1723'=$true;
    '1773'=$true; '13'=$true;   '1816'=$true; '1817'=$true; '1952'=$true;
    '1772'=$true; '56'=$true;   '211'=$true;  '1769'=$true; '1949'=$true;
    '144'=$true;  '1550'=$true; '6'=$true;    '174'=$true
}

# ── Extraire tous les rackType du dataset ──
$raw = [System.IO.File]::ReadAllText($datasetPath, [System.Text.Encoding]::UTF8)
$typeMatches = [regex]::Matches($raw, 'rackType:"(TYPE_\w+)"')
$usedTypes = $typeMatches | ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique
Write-Host "Types utilises dans le dataset: $($usedTypes.Count)"

# ── Fonction: construire _ports{} depuis le mapping JSON ──
function Build-Ports {
    param($meta, [int]$cap)
    
    # Construire depuis cabling_type (plus fiable)
    $ct = $meta.cabling_type
    $pairs = @()
    
    switch ($ct) {
        'flat_48' {
            for ($u = 1; $u -le $cap; $u++) { $pairs += "`"$u`":`"$u`"" }
        }
        'slash2_flat_48' {
            for ($u = 1; $u -le $cap; $u++) { $pairs += "`"$u`":`"1/$u`"" }
        }
        'slash2_3to14_48ports' {
            for ($u = 1; $u -le $cap; $u++) {
                $sl = [Math]::Floor(($u-1)/4) + 3
                $su = (($u-1) % 4) + 1
                $pairs += "`"$u`":`"$sl/$su`""
            }
        }
        'slash2_3to14_24ports_odd' {
            for ($u = 1; $u -le $cap; $u++) {
                $sl = [Math]::Floor(($u-1)/2) + 3
                $su = if (($u-1) % 2 -eq 0) { "1" } else { "3" }
                $pairs += "`"$u`":`"$sl/$su`""
            }
        }
        'slash2_3to26_48ports_odd' {
            for ($u = 1; $u -le $cap; $u++) {
                $sl = [Math]::Floor(($u-1)/2) + 3
                $su = if (($u-1) % 2 -eq 0) { "1" } else { "3" }
                $pairs += "`"$u`":`"$sl/$su`""
            }
        }
        'slash2_1to24_48ports_odd' {
            for ($u = 1; $u -le $cap; $u++) {
                $sl = [Math]::Floor(($u-1)/2) + 1
                $su = if (($u-1) % 2 -eq 0) { "1" } else { "3" }
                $pairs += "`"$u`":`"$sl/$su`""
            }
        }
        'slash2_15to26_48ports' {
            for ($u = 1; $u -le $cap; $u++) {
                $sl = [Math]::Floor(($u-1)/4) + 15
                $su = (($u-1) % 4) + 1
                $pairs += "`"$u`":`"$sl/$su`""
            }
        }
        'slash2_1to28_2u_servers' {
            # 2U servers: slot N -> U_bas=(N-1)*2+1 (odd Us only)
            for ($u = 1; $u -le $cap; $u += 2) {
                $sl = [Math]::Floor(($u-1)/2) + 1
                $pairs += "`"$u`":`"$sl/1`""
                if ($u+1 -le $cap) { $pairs += "`"$($u+1)`":`"$sl/1`"" }
            }
        }
        'eth_slash2_12to19_32ports' {
            for ($u = 1; $u -le $cap; $u++) {
                $sl = [Math]::Floor(($u-1)/4) + 12
                $su = (($u-1) % 4) + 1
                $pairs += "`"$u`":`"Ethernet$sl/$su`""
            }
        }
        'eth_slash2_15to20_24ports' {
            for ($u = 1; $u -le $cap; $u++) {
                $sl = [Math]::Floor(($u-1)/4) + 15
                $su = (($u-1) % 4) + 1
                $pairs += "`"$u`":`"Ethernet$sl/$su`""
            }
        }
        'eth_slash2_15to26_48ports' {
            for ($u = 1; $u -le $cap; $u++) {
                $sl = [Math]::Floor(($u-1)/4) + 15
                $su = (($u-1) % 4) + 1
                $pairs += "`"$u`":`"Ethernet$sl/$su`""
            }
        }
        'eth_slash2_15to26_36ports_sub123' {
            for ($u = 1; $u -le $cap; $u++) {
                $sl = [Math]::Floor(($u-1)/3) + 15
                $su = (($u-1) % 3) + 1
                $pairs += "`"$u`":`"Ethernet$sl/$su`""
            }
        }
        'eth_slash2_16to26_44ports' {
            for ($u = 1; $u -le $cap; $u++) {
                $sl = [Math]::Floor(($u-1)/4) + 16
                $su = (($u-1) % 4) + 1
                $pairs += "`"$u`":`"Ethernet$sl/$su`""
            }
        }
        'eth_slash3_7to30_96ports' {
            for ($u = 1; $u -le $cap; $u++) {
                $sl = [Math]::Floor(($u-1)/4) + 7
                $su = (($u-1) % 4) + 1
                $pairs += "`"$u`":`"Ethernet1/$sl/$su`""
            }
        }
        'eth_slash2_3to26_48ports_odd' {
            for ($u = 1; $u -le $cap; $u++) {
                $sl = [Math]::Floor(($u-1)/2) + 3
                $su = if (($u-1) % 2 -eq 0) { "1" } else { "3" }
                $pairs += "`"$u`":`"Ethernet$sl/$su`""
            }
        }
        default {
            # chassis_sw1n ou inconnu: U direct
            for ($u = 1; $u -le $cap; $u++) { $pairs += "`"$u`":`"$u`"" }
        }
    }
    
    return "{" + ($pairs -join ",") + "}"
}

# ── Generer les entrees manquantes ──
$lines = [System.Collections.Generic.List[string]]::new()
$generated = 0

foreach ($typeName in $usedTypes) {
    # Extraire typeId depuis le nom (ex: TYPE_48U_1963 -> 1963)
    if (-not ($typeName -match '^TYPE_(\d+)U_(\w+)$')) { continue }
    $cap    = [int]$Matches[1]
    $typeId = $Matches[2]
    
    # Deja defini ?
    if ($alreadyDefined.ContainsKey($typeId)) { continue }
    
    # Trouver le mapping
    $m = $typeToMapping[$typeId]
    if (-not $m) {
        Write-Warning "Type $typeName (id=$typeId) non trouve dans mapping -- skip"
        continue
    }
    
    $ct       = $m.cabling_type
    $halfU    = ($ct -eq 'eth_slash3_7to30_96ports')
    $halfPart = if ($halfU) { ",halfUSlots:true" } else { "" }
    $portsStr = Build-Ports -meta $m -cap $cap
    
    # Label lisible
    $ctShort = $ct -replace '^eth_', '' -replace '^slash2_', 'sl2_' -replace '^slash2', 'sl2' -replace 'chassis_sw1n', 'chassis'
    $label   = "${cap}U - $ctShort ($typeId)"
    
    $lines.Add("  // $typeName ($ct)")
    $lines.Add("  ${typeName}:{label:`"$label`",capacityU:$cap${halfPart},_ports:$portsStr,mapPortByU:function(u){return this._ports[String(u)]||`"??`";}},")
    $generated++
}

Write-Host "Entrees generees: $generated"

$content = $lines -join "`r`n"
[System.IO.File]::WriteAllText($outputPath, $content, [System.Text.Encoding]::UTF8)
Write-Host "Ecrit dans: $outputPath"
