$data = Import-Csv 'c:\Users\aamartin\Documents\VibeCode U VIZ\park-gra-pour-claude.csv' | Where-Object {$_.rack -match '^G4'}

# Mapping connu (depuis le script de generation)
$known = @('1962','1723','1774','1773','1767','13','1816','1817','1710','1941','1952','1772','1819','56','211','1769','1949','144','1550','174','6')

Write-Host "=== rack_type_id dans G4 (connus vs inconnus) ==="
$byType = $data | Group-Object rack_type_id | Sort-Object {[int]$_.Count} -Descending
foreach ($g in $byType) {
    $tid = $g.Name
    $racks = ($g.Group.rack | Sort-Object -Unique)
    $rackCount = $racks.Count
    $status = if ($known -contains $tid) { "OK    " } else { "INCONNU" }
    $rackList = ($racks | Select-Object -First 4) -join ","
    Write-Host ("  [$status] type=" + $tid.PadLeft(5) + "  lignes=" + ([string]$g.Count).PadLeft(5) + "  racks=" + $rackCount + "  ex: " + $rackList)
}

Write-Host ""
Write-Host "=== Ports ignores : type inconnu ==="
$data | Where-Object { $known -notcontains $_.rack_type_id } | Group-Object rack_type_id | ForEach-Object {
    $tid = $_.Name
    $rks = ($_.Group.rack | Sort-Object -Unique) -join ", "
    Write-Host "  type=$tid racks: $rks"
    $_.Group | Select-Object -First 3 | ForEach-Object {
        Write-Host "    ex: rack=$($_.rack) port=$($_.port) u_size=$($_.u_size)"
    }
}

Write-Host ""
Write-Host "=== Ports ignores : type connu mais port non matché ==="
# Simuler Get-UFromPort pour chaque ligne
$unmapped = $data | Where-Object {
    $tid = $_.rack_type_id
    $port = $_.port
    if ($known -notcontains $tid) { return $false } # deja compte au-dessus
    $matched = $false
    if ($tid -in @('1962','1723','1774','1773') -and $port -match 'Ethernet1/(\d+)/(\d+)') { $matched = $true }
    elseif ($tid -in @('13','1816','1817','1710','1772','1952','1941','56','1819','211','1769') -and $port -match 'Ethernet(\d+)/(\d+)') { $matched = $true }
    elseif ($tid -eq '1949' -and $port -match 'Ethernet(\d+)/(\d+)') { $matched = $true }
    elseif ($tid -eq '1767' -and $port -match '^\d+$') { $matched = $true }
    elseif ($tid -in @('144','1550','6','174') -and $port -match '^(\d+)/(\d+)$') { $matched = $true }
    return (-not $matched)
}
Write-Host "  Total non-matches: $($unmapped.Count)"
$unmapped | Group-Object rack_type_id,port | Sort-Object Count -Descending | Select-Object -First 15 | ForEach-Object {
    Write-Host ("  type=" + $_.Name + "  x" + $_.Count)
}
