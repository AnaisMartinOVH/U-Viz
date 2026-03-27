$raw   = [System.IO.File]::ReadAllText("data\dataset.json")
$rtRaw = [System.IO.File]::ReadAllText("data\rack-types.js")

$inJson = [regex]::Matches($raw,   '"(TYPE_[^"]+)"') | ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique
$inRT   = [regex]::Matches($rtRaw, '(TYPE_\w+)\s*:') | ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique

$missing = $inJson | Where-Object { $_ -notlike "TYPE_UNKNOWN_*" -and $inRT -notcontains $_ }
Write-Host "=== Types manquants dans rack-types.js ==="
$missing | ForEach-Object { Write-Host $_ }
