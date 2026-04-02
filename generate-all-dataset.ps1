# ============================================================
# generate-all-dataset.ps1
# Genere var testDataGZ depuis park-gra-pour-claude.csv
# Zones G1, G2, G3, G4 -- driven par mapping-network-u.json
# ============================================================

$csvPath     = "c:\Users\aamartin\Documents\VibeCode U VIZ\park-gra-pour-claude-full.csv"
$ajoutPath   = "c:\Users\aamartin\Documents\VibeCode U VIZ\park-gra-ajout.txt"
$mappingPath = "c:\Users\aamartin\Documents\VibeCode U VIZ\mapping-network-u.json"
$outputJs    = "c:\Users\aamartin\Documents\VibeCode U VIZ\g1234-dataset.js"

# ============================================================
# Lire le JSON de mapping
# ============================================================
Write-Host "Lecture mapping-network-u.json..."
$mappingRaw = Get-Content $mappingPath -Raw | ConvertFrom-Json
$mappings   = $mappingRaw.mappings

# Construire un index typeId -> mapping
$typeToMapping = @{}
foreach ($m in $mappings) {
    if ($m.status -eq 'incomplete') { continue }
    foreach ($tid in $m.racktypes) {
        $typeToMapping[$tid] = $m
    }
}
Write-Host "Types connus dans le JSON: $($typeToMapping.Count)"

# ============================================================
# Deduire capacityU et half depuis le mapping
# ============================================================
function Get-RackMeta {
    param([string]$typeId)
    $m = $typeToMapping[$typeId]
    if (-not $m) { return $null }

    $cap  = if ($m.port_count) { [int]$m.port_count } else { 48 }
    $half = ($m.cabling_type -eq 'eth_slash3_7to30_96ports')

    # Construire un label lisible
    $label = $m.cabling_type + "_" + $typeId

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

    return @{ type=$typeName; cap=$cap; half=$half; cabling=$m.cabling_type; label=$label }
}

# ============================================================
# Port -> U  (driven par cabling_type du JSON)
# ============================================================
function Get-UFromPort {
    param([string]$port, [string]$typeId)

    $m = $typeToMapping[$typeId]
    if (-not $m) { return $null }

    $ct = $m.cabling_type

    switch ($ct) {

        # ── U = port direct (flat numeric) ──────────────────────────────
        'flat_48' {
            if ($port -match '^(\d+)$') { return [int]$Matches[1] }
            return $null
        }

        # ── U = subport (format 1/N) ─────────────────────────────────────
        'slash2_flat_48' {
            if ($port -match '^1/(\d+)$') { return [int]$Matches[1] }
            # fallback: certains types ont aussi des ports numeriques purs
            if ($port -match '^(\d+)$') { return [int]$Matches[1] }
            return $null
        }

        # ── slash2 slots 3-14, 4 subports ────────────────────────────────
        'slash2_3to14_48ports' {
            if ($port -match '^(\d+)/(\d+)$') {
                $sl=[int]$Matches[1]; $su=[int]$Matches[2]
                return ($sl - 3) * 4 + $su
            }
            return $null
        }

        # ── slash2 slots 3-14, subports /1 /3 seulement (24 ports) ──────
        'slash2_3to14_24ports_odd' {
            if ($port -match '^(\d+)/(\d+)$') {
                $sl=[int]$Matches[1]; $su=[int]$Matches[2]
                $idx = if ($su -eq 1) { 1 } else { 2 }
                return ($sl - 3) * 2 + $idx
            }
            return $null
        }

        # ── slash2 slots 3-26, subports /1 /3 ───────────────────────────
        'slash2_3to26_48ports_odd' {
            if ($port -match '^(\d+)/(\d+)$') {
                $sl=[int]$Matches[1]; $su=[int]$Matches[2]
                $idx = if ($su -eq 1) { 1 } else { 2 }
                return ($sl - 3) * 2 + $idx
            }
            return $null
        }

        # ── slash2 slots 1-24, subports /1 /3 ───────────────────────────
        'slash2_1to24_48ports_odd' {
            if ($port -match '^(\d+)/(\d+)$') {
                $sl=[int]$Matches[1]; $su=[int]$Matches[2]
                $idx = if ($su -eq 1) { 1 } else { 2 }
                return ($sl - 1) * 2 + $idx
            }
            return $null
        }

        # ── slash2 slots 15-26, 4 subports ───────────────────────────────
        'slash2_15to26_48ports' {
            if ($port -match '^(\d+)/(\d+)$') {
                $sl=[int]$Matches[1]; $su=[int]$Matches[2]
                return ($sl - 15) * 4 + $su
            }
            return $null
        }

        # ── slash2 2U servers (slots 1-24 = U impairs) ───────────────────
        'slash2_1to28_2u_servers' {
            if ($port -match '^(\d+)/1$') {
                $sl=[int]$Matches[1]
                if ($sl -ge 1 -and $sl -le 24) { return ($sl - 1) * 2 + 1 }
            }
            return $null
        }

        # ── Ethernet slash2 slots 12-19 ───────────────────────────────────
        'eth_slash2_12to19_32ports' {
            if ($port -match '^Ethernet(\d+)/(\d+)$') {
                $sl=[int]$Matches[1]; $su=[int]$Matches[2]
                return ($sl - 12) * 4 + $su
            }
            return $null
        }
        # ── Ethernet slash2 slots 12-20, 36 ports (rack_type 1946, baies 4U) ──────
        'eth_slash2_12to20_36ports' {
            if ($port -match '^Ethernet(\d+)/(\d+)$') {
                $sl=[int]$Matches[1]; $su=[int]$Matches[2]
                return ($sl - 12) * 4 + $su
            }
            return $null
        }
        # ── Ethernet slash2 slots 15-20, 24 ports ────────────────────────
        'eth_slash2_15to20_24ports' {
            if ($port -match '^Ethernet(\d+)/(\d+)$') {
                $sl=[int]$Matches[1]; $su=[int]$Matches[2]
                return ($sl - 15) * 4 + $su
            }
            return $null
        }

        # ── Ethernet slash2 slots 15-26, 48 ports ────────────────────────
        'eth_slash2_15to26_48ports' {
            if ($port -match '^Ethernet(\d+)/(\d+)$') {
                $sl=[int]$Matches[1]; $su=[int]$Matches[2]
                return ($sl - 15) * 4 + $su
            }
            return $null
        }

        # ── Ethernet slash2 slots 15-26, 36 ports sub 1-2-3 ─────────────
        'eth_slash2_15to26_36ports_sub123' {
            if ($port -match '^Ethernet(\d+)/(\d+)$') {
                $sl=[int]$Matches[1]; $su=[int]$Matches[2]
                return ($sl - 15) * 3 + $su
            }
            return $null
        }

        # ── Ethernet slash2 slots 16-26, 44 ports ────────────────────────
        'eth_slash2_16to26_44ports' {
            if ($port -match '^Ethernet(\d+)/(\d+)$') {
                $sl=[int]$Matches[1]; $su=[int]$Matches[2]
                return ($sl - 16) * 4 + $su
            }
            return $null
        }

        # ── Ethernet slash3 slots 7-30, 96 ports 0.5U ────────────────────
        'eth_slash3_7to30_96ports' {
            if ($port -match '^(?:Ethernet)?1/(\d+)/(\d+)$') {
                $sl=[int]$Matches[1]; $su=[int]$Matches[2]
                return ($sl - 7) * 4 + $su
            }
            return $null
        }

        # ── Ethernet slash2 slots 3-26, subports /1 /3, 48 ports ─────────
        'eth_slash2_3to26_48ports_odd' {
            if ($port -match '^Ethernet(\d+)/(\d+)$') {
                $sl=[int]$Matches[1]; $su=[int]$Matches[2]
                $idx = if ($su -eq 1) { 1 } else { 2 }
                return ($sl - 3) * 2 + $idx
            }
            return $null
        }

        # ── Format chassis SW/1/N (ex: 104/1/25) ─────────────────────────────
        # sw_id/1/N -> U = N
        'chassis_sw1n' {
            if ($port -match '^\d+/1/(\d+)$') { return [int]$Matches[1] }
            return $null
        }

        # ── Pas un cabling_type JSON propre mais detecte par pattern ──────────
        default {
            # Chassis style: SW/1/N -> U = N
            if ($port -match '^\d+/1/(\d+)$') { return [int]$Matches[1] }
            # Slash2 generique: slot/sub -> heuristique par valeur max subport
            if ($port -match '^(\d+)/(\d+)$') {
                $sl=[int]$Matches[1]; $su=[int]$Matches[2]
                # Si le slot est 1 et sub raisonnable -> slash2_flat
                if ($sl -eq 1 -and $su -ge 1 -and $su -le 96) { return $su }
                # Sinon slot/sub standard avec base auto
                return $su  # fallback conservateur
            }
            # Flat numeric
            if ($port -match '^(\d+)$') { return [int]$Matches[1] }
            return $null
        }
    }
}

# ============================================================
# Detecter les types chassis (SW/1/N) non couverts par JSON
# Ces types utilisent le subport comme U direct
# ============================================================
$chassisTypes = @(
    '5','8','15','16','21','25','26','39','46','47','52','53','60','75','80','91',
    '97','101','103','108','125','131','147','158','162','166','177','182','191',
    '214','220','225','231','242','244','265','279','283','294'
)
# Pour ces types: port = SW/1/N -> U = N
# On les ajoute comme flat_48 etendu si pas deja dans le JSON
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
# u_size -> heightU + flags
# ============================================================
function Get-ServerSize {
    param([string]$uSize, [string]$typeId)
    # Si u_size est renseigne, l'utiliser directement
    if ($uSize -and $uSize.Trim()) {
        switch ($uSize) {
            '0.25U' { return @{ h=1; slim=$false; quarterU=$true  } }
            '0.5U'  { return @{ h=1; slim=$true;  quarterU=$false } }
            '1U'    { return @{ h=1; slim=$false; quarterU=$false } }
            '1UXL'  { return @{ h=1; slim=$false; quarterU=$false } }
            '2U'    { return @{ h=2; slim=$false; quarterU=$false } }
            '3U'    { return @{ h=3; slim=$false; quarterU=$false } }
            '4U'    { return @{ h=4; slim=$false; quarterU=$false } }
            '5U'    { return @{ h=5; slim=$false; quarterU=$false } }
            default { return @{ h=1; slim=$false; quarterU=$false } }
        }
    }
    # Sinon deduire du u_size majoritaire dans le meme rack via $rackUSizeCache
    if ($typeId -and $script:rackUSizeCache.ContainsKey($typeId)) {
        $fallback = $script:rackUSizeCache[$typeId]
        if ($fallback -and $fallback.Trim()) {
            # Recurse avec la valeur trouvee
            return Get-ServerSize -uSize $fallback -typeId ''
        }
    }
    return @{ h=1; slim=$false; quarterU=$false }
}

# ============================================================
# Lecture CSV principal
# ============================================================
Write-Host "Lecture CSV principal..."
$csv  = Import-Csv $csvPath
$data = $csv | Where-Object { $_.rack -match '^[Gg][1-4]' }
# Normaliser rack en majuscules
$data | ForEach-Object { $_.rack = $_.rack.ToUpper() }
# Convertir en ArrayList pour l'ajout efficace
$dataList = [System.Collections.ArrayList]::new()
$dataList.AddRange(@($data))
Write-Host "Total lignes G1-G4 (CSV principal): $($dataList.Count)"

# ============================================================
# Lecture fichier ajout (TSV) -- serveurs supplementaires
# ============================================================
# Mapping etats francais -> anglais
$stateMapFr = @{
    'Livree'='delivered'; 'Connectee'='connected'; 'Prete'='ready';
    'Installee'='installed'; 'Recycled'='recycled'; 'Recycling'='recycling';
    'recyclingFailed'='recyclingfailed'; 'CheckFailed'='checkfailed';
    'benchFailed'='benchfailed'; 'CheckParis'='checkparis';
    'Hackee'='hacked'; 'BloqueeEnAttente'='blocked'; 'Reservee'='reserved';
    'toBench'='tobench'; 'toCustomize'='tocustomize';
    'AReinstaller'='toreinstall'; 'ADeracker'='recycling';
    'Deracke'='recycled'; 'Arretee'='blocked';
    'EnAttenteDeMontage'='reserved'; 'EnReinstallation'='toreinstall';
    'Reinstallee'='installed'; 'ReinstallFailed'='checkfailed';
    'Discovery'='delivered'; 'DiscoveryFailed'='discoveryfailed';
    'exploded'='recycled'; 'spare'='reserved'; 'toFind'='discoveryfailed';
    'benched'='delivered'
}

Write-Host "Lecture fichier ajout $ajoutPath..."
$ajoutNew = 0
$ajoutDup = 0
# Build a set of existing id_machine from main CSV for fast lookup
$existingIdSet = @{}
foreach ($row in $dataList) { $existingIdSet[$row.id_machine] = $true }

Get-Content $ajoutPath | Select-Object -Skip 1 | ForEach-Object {
    $line = $_
    if (-not $line -or $line.Trim().Length -eq 0) { return }
    $fields = $line -split "`t"
    if ($fields.Count -lt 5) { return }
    $id_machine    = $fields[0] -replace '"',''
    $machine_state = $fields[1] -replace '"',''
    $port          = $fields[2] -replace '"',''
    $rack          = ($fields[3] -replace '"','').ToUpper()
    $rack_type_id  = $fields[4] -replace '"',''

    # Normaliser: ajouter le prefixe G si absent (ex: 311A05B -> G311A05B)
    if ($rack -match '^\d' -and $rack -notmatch '^G') { $rack = "G$rack" }

    # Filtre: seulement les racks G1-G4
    if ($rack -notmatch '^G[1-4]') { return }

    # Skip si deja dans le CSV principal
    if ($existingIdSet.ContainsKey($id_machine)) { $ajoutDup++; return }

    # Mapper l'etat
    $stateEn = if ($stateMapFr.ContainsKey($machine_state)) { $stateMapFr[$machine_state] } else { $machine_state.ToLower() }

    # Creer un objet compatible avec le format attendu par $data
    $obj = [pscustomobject]@{
        datacenter    = 'g'
        rack          = $rack
        id_machine    = $id_machine
        rack_type_id  = $rack_type_id
        rack_capacity = ''
        port          = $port
        u_size        = ''
        machine_state = $stateEn
    }
    [void]$dataList.Add($obj)
    $existingIdSet[$id_machine] = $true
    $ajoutNew++
}
$data = $dataList
Write-Host "Ajout: $ajoutNew nouveaux serveurs, $ajoutDup doublons ignores"
Write-Host "Total lignes apres fusion: $($data.Count)"

# ============================================================
# Construire un cache u_size par rack_type_id
# Pour les serveurs sans u_size (fichier ajout), on deduit
# la taille du serveur a partir du u_size majoritaire
# des serveurs connus du meme type de rack
# ============================================================
$script:rackUSizeCache = @{}
$uSizeCounts = @{}
foreach ($row in $data) {
    if (-not $row.u_size -or -not $row.u_size.Trim()) { continue }
    $tid = $row.rack_type_id
    if (-not $tid) { continue }
    if (-not $uSizeCounts.ContainsKey($tid)) { $uSizeCounts[$tid] = @{} }
    $us = $row.u_size.Trim()
    if (-not $uSizeCounts[$tid].ContainsKey($us)) { $uSizeCounts[$tid][$us] = 0 }
    $uSizeCounts[$tid][$us]++
}
foreach ($tid in $uSizeCounts.Keys) {
    $best = ''; $bestCnt = 0
    foreach ($kv in $uSizeCounts[$tid].GetEnumerator()) {
        if ($kv.Value -gt $bestCnt) { $best = $kv.Key; $bestCnt = $kv.Value }
    }
    if ($best) { $script:rackUSizeCache[$tid] = $best }
}
Write-Host "Cache u_size par type: $($script:rackUSizeCache.Count) types connus"
# Afficher quelques exemples
foreach ($ex in @('141','160','135','98')) {
    if ($script:rackUSizeCache.ContainsKey($ex)) {
        Write-Host "  Type $ex -> u_size majoritaire: $($script:rackUSizeCache[$ex])"
    }
}

# ============================================================
# Identifier les salles par zone (G1xx, G2xx, G3xx, G4xx)
# Salle = les 4 premiers caractères du rack (ex: G401, G131)
# ============================================================
$salles = $data | Select-Object -ExpandProperty rack | ForEach-Object {
    if ($_ -match '^(G\d\d\d)') { $Matches[1] }
} | Sort-Object -Unique

Write-Host "Salles trouvees: $($salles.Count)"

# Grouper par zone principale G1/G2/G3/G4
$zones = $salles | ForEach-Object {
    if ($_ -match '^(G\d)') { $Matches[1] }
} | Sort-Object -Unique
Write-Host "Zones: $($zones -join ', ')"

# ============================================================
# Main: build dataset
# ============================================================
$lines        = [System.Collections.Generic.List[string]]::new()
$totalSrvAll  = 0
$totalSkipAll = 0
$totalUnknown = 0
$q            = '"'

$lines.Add('var testDataGZ = [')

$dcIdx    = 0
$dcTotal  = $salles.Count

foreach ($salle in $salles) {
    $zone       = if ($salle -match '^(G\d)') { $Matches[1] } else { 'G?' }
    $salleNum   = $salle -replace '^G', ''
    $salleId    = "dc-$($salle.ToLower())"
    $salleName  = "DC $salle"
    $location   = "Zone $zone - Salle $salle"
    $dcComma    = if ($dcIdx -lt ($dcTotal - 1)) { ',' } else { '' }

    $salleRacks = $data | Where-Object { $_.rack -match "^$salle" }
    $rackNames  = $salleRacks | Select-Object -ExpandProperty rack | Sort-Object -Unique

    $lines.Add('  {')
    $lines.Add("    id:${q}$salleId${q},")
    $lines.Add("    name:${q}$salleName${q},")
    $lines.Add("    location:${q}$location${q},")
    $lines.Add("    zone:${q}Zone $zone${q},")
    $lines.Add("    sousZone:${q}$zone${q},")
    $lines.Add('    pue:1.4,')
    $lines.Add('    cooling:"Air froid",')
    $lines.Add('    racks:[')

    $rackIdx = 0

    foreach ($rn in $rackNames) {
        $rows   = $salleRacks | Where-Object { $_.rack -eq $rn }
        $typeId = $rows[0].rack_type_id
        $meta   = Get-RackMeta -typeId $typeId

        if (-not $meta) {
            $totalUnknown++
            Write-Warning "rack_type_id inconnu: '$typeId' pour rack $rn -- inclus sans placement U"
            # Inclure le rack sans placement U (unmapped)
            $rackComma = if ($rackIdx -lt ($rackNames.Count - 1)) { ',' } else { '' }
            $unmappedSrvs = [System.Collections.Generic.List[string]]::new()
            $portSeen2 = @{}
            foreach ($row in $rows) {
                if (-not $portSeen2.ContainsKey($row.port)) {
                    $portSeen2[$row.port] = $true
                    $sid   = "srv-$($row.id_machine)"
                    $snm   = $row.id_machine
                    $portStr = $row.port -replace "'","\\'"
                    $stateStr2 = if ($row.machine_state) { $row.machine_state -replace "'","\\'" } else { 'unknown' }
                    $unmappedSrvs.Add("{id:${q}$sid${q},name:${q}$snm${q},port:${q}$portStr${q},state:${q}$stateStr2${q}}")
                }
            }
            $lines.Add('      {')
            $lines.Add("        id:${q}$rn${q},")
            $lines.Add("        name:${q}$rn${q},")
            $lines.Add("        rackType:${q}TYPE_UNKNOWN_${typeId}${q},")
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

        $rackType  = $meta.type
        $rackComma = if ($rackIdx -lt ($rackNames.Count - 1)) { ',' } else { '' }

        # ── Dedup par port (prioriser connected > delivered > reste) ──
        $statePriority = @{
            'delivered'=1; 'connected'=2; 'ready'=3; 'installed'=4;
            'tocustomize'=5; 'toreinstall'=6; 'tobench'=7; 'reserved'=8;
            'benchfailed'=10; 'checkfailed'=11; 'checkparis'=12;
            'recycling'=20; 'recycled'=21; 'recyclingfailed'=22;
            'blocked'=30; 'hacked'=31; 'discoveryfailed'=32; 'unknown'=99
        }
        $rowsByPort = @{}
        foreach ($row in $rows) {
            $pk = $row.port
            if (-not $rowsByPort.ContainsKey($pk)) {
                $rowsByPort[$pk] = $row
            } else {
                $curPrio = if ($statePriority.ContainsKey($row.machine_state)) { $statePriority[$row.machine_state] } else { 50 }
                $oldPrio = if ($statePriority.ContainsKey($rowsByPort[$pk].machine_state)) { $statePriority[$rowsByPort[$pk].machine_state] } else { 50 }
                if ($curPrio -lt $oldPrio) {
                    $rowsByPort[$pk] = $row
                }
            }
        }
        $dedupRows = $rowsByPort.Values

        # ── Determiner le heightU de ce rack ──
        $szRef = Get-ServerSize -uSize '' -typeId $typeId
        $rackHeightU = $szRef.h

        # ── Pour les racks multi-U flat : calculer U par rang de port ──
        # Dans les cabling flat (flat_48, slash2_flat_48), quand heightU > 1,
        # le port n'est PAS le U direct mais un identifiant de slot.
        # On trie les ports numeriquement et on attribue U = (rang-1)*heightU + 1
        $portToRankU = @{}
        if ($rackHeightU -gt 1 -and ($meta.cabling -eq 'flat_48' -or $meta.cabling -eq 'slash2_flat_48')) {
            # Extraire le numero de port pour chaque ligne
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

        # ── Calculer uVal + dedup par uVal ──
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
        # Pour les multi-U, le dernier serveur occupe heightU U supplementaires
        $maxEnd = if ($rackHeightU -gt 1 -and $maxObservedU -gt 0) { $maxObservedU + $rackHeightU - 1 } else { $maxObservedU }
        $capU = [math]::Max($meta.cap, $(if ($maxEnd -gt 0) { $maxEnd } else { 0 }))

        $seenU       = @{}
        $srvList     = [System.Collections.Generic.List[object]]::new()
        $unplacedList = [System.Collections.Generic.List[object]]::new()
        $skipped     = 0

        foreach ($row in $dedupRows) {
            $sz        = Get-ServerSize -uSize $row.u_size -typeId $typeId
            # Calculer le U : soit par rang de port (multi-U flat), soit par mapping standard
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
            $isImportant = ($row.machine_state -eq 'delivered' -or $row.machine_state -eq 'connected')

            # Si on ne peut pas placer ce serveur
            if ($null -eq $uVal -or $uVal -le 0 -or $uVal -gt $capU) {
                if ($isImportant) {
                    # Serveur delivered/connected : ne jamais ignorer, ajouter sans placement
                    $unplacedList.Add([pscustomobject]@{
                        line = "{id:${q}$sid${q},name:${q}$snm${q},port:${q}$portStr${q},state:${q}$stateStr${q}}"
                    })
                } else { $skipped++ }
                continue
            }
            if ($seenU.ContainsKey("$uVal")) {
                if ($isImportant) {
                    $unplacedList.Add([pscustomobject]@{
                        line = "{id:${q}$sid${q},name:${q}$snm${q},port:${q}$portStr${q},state:${q}$stateStr${q}}"
                    })
                } else { $skipped++ }
                continue
            }
            $seenU["$uVal"] = $true

            $slimPart  = if ($sz.slim) { ',slimHalfU:true' } else { '' }
            $srvList.Add([pscustomobject]@{
                uVal = $uVal
                line = "{id:${q}$sid${q},name:${q}$snm${q},uStart:$uVal,heightU:$($sz.h),port:${q}$portStr${q},state:${q}$stateStr${q}$slimPart}"
            })
        }

        $serversSorted = $srvList | Sort-Object uVal
        $totalSkipAll += $skipped
        $totalSrvAll  += $serversSorted.Count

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
        # Serveurs non places (delivered/connected qu'on ne peut pas mapper)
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

# Copie automatique vers data/dataset.js (utilisé par l'app)
$datasetJs = Join-Path (Split-Path $outputJs -Parent) "data\dataset.js"
[System.IO.File]::WriteAllText($datasetJs, $content, [System.Text.Encoding]::UTF8)

Write-Host ""
Write-Host "============================================"
Write-Host "Fichier genere : $outputJs"
Write-Host "Copie vers     : $datasetJs"
Write-Host "Serveurs places : $totalSrvAll"
Write-Host "Ports ignores   : $totalSkipAll"
Write-Host "Types inconnus  : $totalUnknown racks ignores"
Write-Host "============================================"
