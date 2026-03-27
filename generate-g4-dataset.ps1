# ============================================================
# generate-g4-dataset.ps1
# Genere var testDataGZ depuis park-gra-pour-claude.csv
# Zone G4 uniquement -- racks G401-G406
# ============================================================

$csvPath  = "c:\Users\aamartin\Documents\VibeCode U VIZ\park-gra-pour-claude.csv"
$outputJs = "c:\Users\aamartin\Documents\VibeCode U VIZ\g4-dataset.js"

Write-Host "Lecture CSV..."
$csv = Import-Csv $csvPath
$g4  = $csv | Where-Object { $_.rack -match '^G4' }
Write-Host "Serveurs G4 : $($g4.Count)"

# ============================================================
# Mapping rack_type_id -> rackType name
# ============================================================
$rackTypeMeta = @{
  '1962' = @{ type='TYPE_96U_ARISTA_E1';   cap=96; half=$true  }
  '1723' = @{ type='TYPE_96U_ARISTA_1723'; cap=96; half=$true  }
  '1774' = @{ type='TYPE_48U_ARISTA_E1';   cap=48; half=$false }
  '1773' = @{ type='TYPE_48U_ARISTA_1773'; cap=48; half=$false }
  '1767' = @{ type='TYPE_48U_FLAT';        cap=48; half=$false }
  '13'   = @{ type='TYPE_48U_CISCO_13';    cap=48; half=$false }
  '1816' = @{ type='TYPE_48U_CISCO_1816';  cap=48; half=$false }
  '1817' = @{ type='TYPE_48U_CISCO_1817';  cap=48; half=$false }
  '1710' = @{ type='TYPE_48U_CISCO_E2';    cap=48; half=$false }
  '1941' = @{ type='TYPE_44U_CISCO_E2';    cap=48; half=$false }
  '1952' = @{ type='TYPE_48U_CISCO_1952';  cap=48; half=$false }
  '1772' = @{ type='TYPE_48U_CISCO_1772';  cap=48; half=$false }
  '1819' = @{ type='TYPE_32U_CISCO_E2';    cap=12; half=$false }
  '56'   = @{ type='TYPE_12U_CISCO_56';    cap=12; half=$false }
  '211'  = @{ type='TYPE_24U_CISCO_211';   cap=24; half=$false }
  '1769' = @{ type='TYPE_24U_CISCO_1769';  cap=24; half=$false }
  '1949' = @{ type='TYPE_48U_ETH_1949';    cap=48; half=$false }
  '144'  = @{ type='TYPE_48U_SLASH2_144';  cap=48; half=$false }
  '1550' = @{ type='TYPE_48U_SLASH2_1550'; cap=48; half=$false }
  '174'  = @{ type='TYPE_24U_SLASH2_174';  cap=24; half=$false }
  '6'    = @{ type='TYPE_24U_SLASH2_6';    cap=24; half=$false }
}

# ============================================================
# Port -> U
# ============================================================
function Get-UFromPort {
  param([string]$port, [string]$typeId)

  # eth_slash3: Ethernet1/slot/subport  (1962,1723,1774,1773)
  if ($typeId -in @('1962','1723','1774','1773')) {
    if ($port -match '^(?:Ethernet)?1/(\d+)/(\d+)$') {
      $slot = [int]$Matches[1]; $sub = [int]$Matches[2]
      return ($slot - 7) * 4 + $sub
    }
    return $null
  }

  # eth_slash2 15-26 (13,1816,1817,1710,1772,1952)
  if ($typeId -in @('13','1816','1817','1710','1772','1952')) {
    if ($port -match '^Ethernet(\d+)/(\d+)$') {
      $slot = [int]$Matches[1]; $sub = [int]$Matches[2]
      return ($slot - 15) * 4 + $sub
    }
    return $null
  }

  # eth_slash2 16-26 (1941)
  if ($typeId -eq '1941') {
    if ($port -match '^Ethernet(\d+)/(\d+)$') {
      $slot = [int]$Matches[1]; $sub = [int]$Matches[2]
      return ($slot - 16) * 4 + $sub
    }
    return $null
  }

  # eth_slash2 12-19 (56,1819) : per-rack slot base detection
  if ($typeId -in @('56','1819')) {
    if ($port -match '^Ethernet(\d+)/(\d+)$') {
      $slot = [int]$Matches[1]; $sub = [int]$Matches[2]
      return ($slot - 12) * 4 + $sub
    }
    return $null
  }

  # eth_slash2 15-20 24 ports (211,1769)
  if ($typeId -in @('211','1769')) {
    if ($port -match '^Ethernet(\d+)/(\d+)$') {
      $slot = [int]$Matches[1]; $sub = [int]$Matches[2]
      return ($slot - 15) * 4 + $sub
    }
    return $null
  }

  # eth_slash2_3to26 odd subports (1949)
  if ($typeId -eq '1949') {
    if ($port -match '^Ethernet(\d+)/(\d+)$') {
      $slot = [int]$Matches[1]; $sub = [int]$Matches[2]
      $subIdx = if ($sub -eq 1) { 1 } else { 2 }
      return ($slot - 3) * 2 + $subIdx
    }
    return $null
  }

  # flat numeric (1767)
  if ($typeId -eq '1767') {
    if ($port -match '^\d+$') { return [int]$port }
    return $null
  }

  # slash2 15-26 (144)
  if ($typeId -eq '144') {
    if ($port -match '^(\d+)/(\d+)$') {
      $slot = [int]$Matches[1]; $sub = [int]$Matches[2]
      return ($slot - 15) * 4 + $sub
    }
    return $null
  }

  # slash2_3to26 odd (1550,6)
  if ($typeId -in @('1550','6')) {
    if ($port -match '^(\d+)/(\d+)$') {
      $slot = [int]$Matches[1]; $sub = [int]$Matches[2]
      $subIdx = if ($sub -eq 1) { 1 } else { 2 }
      return ($slot - 3) * 2 + $subIdx
    }
    return $null
  }

  # slash2 3to14 24ports odd (174) : slots 3-14, /1 et /3 -> U=(slot-3)*2+subIdx
  if ($typeId -eq '174') {
    if ($port -match '^(\d+)/(\d+)$') {
      $slot = [int]$Matches[1]; $sub = [int]$Matches[2]
      $subIdx = if ($sub -eq 1) { 1 } else { 2 }
      return ($slot - 3) * 2 + $subIdx
    }
    return $null
  }

  return $null
}

# ============================================================
# u_size -> heightU + slimHalfU flag
# ============================================================
function Get-ServerSize {
  param([string]$uSize)
  switch ($uSize) {
    '0.5U' { return @{ h=1; slim=$true  } }
    '1U'   { return @{ h=1; slim=$false } }
    '1UXL' { return @{ h=1; slim=$false } }
    '2U'   { return @{ h=2; slim=$false } }
    '4U'   { return @{ h=4; slim=$false } }
    '5U'   { return @{ h=5; slim=$false } }
    default{ return @{ h=1; slim=$false } }
  }
}

# ============================================================
# Main: build dataset
# ============================================================
$salles = $g4 | Select-Object -ExpandProperty rack | ForEach-Object {
  if ($_ -match '^G4(\d\d)') { "G4$($Matches[1])" }
} | Sort-Object -Unique

Write-Host "Salles G4 : $($salles -join ', ')"

$lines = [System.Collections.Generic.List[string]]::new()
$lines.Add('var testDataGZ = [')

$dcIdx = 0
$totalSrvAll = 0
$totalSkipAll = 0

foreach ($salle in $salles) {
  $salleNum  = $salle -replace 'G4', ''
  $salleId   = "dc-g4-$salleNum"
  $salleName = "DC G4$salleNum"
  $location  = "Zone G - Salle G4$salleNum"
  $dcComma   = if ($dcIdx -lt ($salles.Count - 1)) { ',' } else { '' }

  $salleRacks = $g4 | Where-Object { $_.rack -match "^G4$salleNum" }
  $rackNames  = $salleRacks | Select-Object -ExpandProperty rack | Sort-Object -Unique

  $lines.Add('  {')
  $q = '"'
  $lines.Add("    id:${q}$salleId${q},")
  $lines.Add("    name:${q}$salleName${q},")
  $lines.Add("    location:${q}$location${q},")
  $lines.Add('    zone:"Zone G",')
  $lines.Add('    sousZone:"G4",')
  $lines.Add('    pue:1.4,')
  $lines.Add('    cooling:"Air froid",')
  $lines.Add('    racks:[')

  $rackIdx = 0

  foreach ($rn in $rackNames) {
    $rows   = $salleRacks | Where-Object { $_.rack -eq $rn }
    $typeId = $rows[0].rack_type_id
    $meta   = $rackTypeMeta[$typeId]

    if (-not $meta) {
      Write-Warning "rack_type_id inconnu: $typeId pour rack $rn -- ignore"
      continue
    }

    $rackType  = $meta.type
    $rackComma = if ($rackIdx -lt ($rackNames.Count - 1)) { ',' } else { '' }

    # ── Étape 1 : dedup par port (1ère ligne gagne — id le plus petit en tri)
    #   Élimine : lignes CSV dupliquées (x2/x4 même machine même port)
    #             conflits de 2 machines différentes sur le même port (erreur CMDB)
    $rowsByPort = @{}
    foreach ($row in $rows) {
      $pk = $row.port
      if (-not $rowsByPort.ContainsKey($pk)) {
        $rowsByPort[$pk] = $row
      } else {
        # garder la machine avec le plus petit id_machine (arbitraire mais reproductible)
        if ([int]$row.id_machine -lt [int]$rowsByPort[$pk].id_machine) {
          $rowsByPort[$pk] = $row
        }
      }
    }
    $dedupRows = $rowsByPort.Values

    # ── Étape 2 : calculer uVal et dedup par uVal (collision de formule, très rare)
    $seenU   = @{}
    $srvList = [System.Collections.Generic.List[object]]::new()
    $skipped = 0

    foreach ($row in $dedupRows) {
      $uVal = Get-UFromPort -port $row.port -typeId $typeId
      $capU = if ($meta.cap) { $meta.cap } else { 48 }
      if ($null -eq $uVal -or $uVal -le 0 -or $uVal -gt $capU) { $skipped++; continue }
      if ($seenU.ContainsKey("$uVal")) { $skipped++; continue }
      $seenU["$uVal"] = $true

      $sz  = Get-ServerSize -uSize $row.u_size
      $sid = "srv-$($row.id_machine)"
      $snm = $row.id_machine
      $slimPart = if ($sz.slim) { ',slimHalfU:true' } else { '' }
      $portStr  = $row.port -replace "'","\\'"
      $srvList.Add([pscustomobject]@{ uVal=$uVal; line="{id:${q}$sid${q},name:${q}$snm${q},uStart:$uVal,heightU:$($sz.h),port:${q}$portStr${q}$slimPart}" })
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

Write-Host "Fichier genere : $outputJs"
Write-Host "Serveurs places : $totalSrvAll"
Write-Host "Ports ignores : $totalSkipAll"
