# ============================================================
# generate-unknown-dataset.ps1
# Génère data/unknown-racks.js :
#   var unknownRacksData = [
#     { typeId: "256", rack: "G401A01", servers: [{id:"123",port:"5/1"}, ...] },
#     ...
#   ]
# Inclut TOUS les racks (mappés, WIP, inconnus) pour l'outil mapping.html
# ============================================================

param(
    [string]$CsvPath     = "c:\Users\aamartin\Documents\VibeCode U VIZ\park-gra-pour-claude-full.csv",
    [string]$MappingPath = "c:\Users\aamartin\Documents\VibeCode U VIZ\mapping-network-u.json",
    [string]$OutputJs    = "c:\Users\aamartin\Documents\VibeCode U VIZ\data\unknown-racks.js"
)

Write-Host "Lecture CSV..."
$csv = Import-Csv $CsvPath
# Filtrer les zones G1-G4 (majuscule et minuscule)
$data = $csv | Where-Object { $_.rack -match '^[Gg][1-4]' }
Write-Host "Lignes G1-G4 : $($data.Count)"

Write-Host "Lecture mapping JSON..."
$mappingRaw = Get-Content $MappingPath -Raw | ConvertFrom-Json
$mappings   = $mappingRaw.mappings

# Index typeId -> cabling_type + status
$typeIndex = @{}
foreach ($m in $mappings) {
    $st = if ($m.status -eq 'incomplete') { 'incomplete' } else { 'mapped' }
    foreach ($tid in $m.racktypes) {
        $typeIndex[$tid] = @{ cabling_type = $m.cabling_type; status = $st }
    }
}
Write-Host "Types mappés connus : $($typeIndex.Count)"

# Grouper les lignes CSV par (type_id, rack)
$grouped = $data | Group-Object rack_type_id

$allEntries  = [System.Collections.Generic.List[string]]::new()
$countByType = @{}

$q = '"'

foreach ($grp in $grouped) {
    $typeId = $grp.Name

    # Pour chaque rack dans ce type
    $rackGroups = $grp.Group | Group-Object rack

    foreach ($rg in $rackGroups) {
        $rackName = $rg.Name

        # Dédupliquer par port
        $portSeen = @{}
        $servers  = [System.Collections.Generic.List[string]]::new()

        foreach ($row in $rg.Group) {
            if (-not $portSeen.ContainsKey($row.port)) {
                $portSeen[$row.port] = $true
                $idEsc   = $row.id_machine -replace "'", "\\'"
                $portEsc = $row.port -replace "'", "\\'"
                $servers.Add("{id:${q}$idEsc${q},port:${q}$portEsc${q}}")
            }
        }

        if ($servers.Count -eq 0) { continue }

        $serversJs = $servers -join ','
        $rackEsc   = $rackName -replace "'", "\\'"
        $allEntries.Add("{typeId:${q}$typeId${q},rack:${q}$rackEsc${q},servers:[$serversJs]}")

        if (-not $countByType.ContainsKey($typeId)) { $countByType[$typeId] = 0 }
        $countByType[$typeId]++
    }
}

Write-Host "Total entrées rack : $($allEntries.Count)"

# Statistiques par statut
$unknown    = ($countByType.Keys | Where-Object { -not $typeIndex.ContainsKey($_) }).Count
$mappedCnt  = ($countByType.Keys | Where-Object { $typeIndex.ContainsKey($_) -and $typeIndex[$_].status -eq 'mapped' }).Count
$incompleteCnt = ($countByType.Keys | Where-Object { $typeIndex.ContainsKey($_) -and $typeIndex[$_].status -eq 'incomplete' }).Count

Write-Host ""
Write-Host "Types inconnus (non mappés) : $unknown"
Write-Host "Types mappés               : $mappedCnt"
Write-Host "Types incomplets           : $incompleteCnt"
Write-Host "Total types vus            : $($countByType.Count)"

$content = "// Généré par generate-unknown-dataset.ps1 -- $(Get-Date -Format 'yyyy-MM-dd HH:mm')`r`n"
$content += "// $($allEntries.Count) entrées rack, $($countByType.Count) types distincts`r`n"
$content += "var unknownRacksData = [`r`n"
$content += ($allEntries -join ",`r`n")
$content += "`r`n];"

[System.IO.File]::WriteAllText($OutputJs, $content, [System.Text.Encoding]::UTF8)
Write-Host ""
Write-Host "Fichier généré : $OutputJs"
