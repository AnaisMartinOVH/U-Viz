param(
  [Parameter(Mandatory)][string]$Url,       # ex: https://dremio.mycompany.com
  [Parameter(Mandatory)][string]$Login,
  [Parameter(Mandatory)][string]$Password,
  [string]$OutFile = "data\dataset-dremio.js",
  [int]$Limit = 10000
)

$ErrorActionPreference = "Stop"
$baseUrl = $Url.TrimEnd("/")

# ── 1. AUTH ──────────────────────────────────────────────────────────────────
Write-Host "[1/4] Authentification sur $baseUrl ..."
$authBody = @{ userName = $Login; password = $Password } | ConvertTo-Json
try {
  $authResp = Invoke-RestMethod `
    -Uri "$baseUrl/apiv2/login" `
    -Method POST `
    -ContentType "application/json" `
    -Body $authBody
} catch {
  Write-Error "Auth échouée : $_"
  exit 1
}
$token = $authResp.token
if (-not $token) { Write-Error "Pas de token dans la réponse auth"; exit 1 }
Write-Host "   Token obtenu OK"

$headers = @{ Authorization = "_dremio$token"; "Content-Type" = "application/json" }

# ── 2. SUBMIT SQL ─────────────────────────────────────────────────────────────
$sql = @"
SELECT
  id_machine,
  rack,
  rack_type_id,
  rack_capacity,
  datacenter,
  u_size,
  port
FROM CINO.Fleet."park_machine_rack_type_port_with_usize"
ORDER BY datacenter, rack, port
"@

Write-Host "[2/4] Soumission de la requête SQL ..."
$sqlBody = @{ sql = $sql; context = @() } | ConvertTo-Json
try {
  $jobResp = Invoke-RestMethod `
    -Uri "$baseUrl/api/v3/sql" `
    -Method POST `
    -Headers $headers `
    -Body $sqlBody
} catch {
  Write-Error "Soumission SQL échouée : $_"
  exit 1
}
$jobId = $jobResp.id
Write-Host "   Job ID : $jobId"

# ── 3. POLL STATUT ────────────────────────────────────────────────────────────
Write-Host "[3/4] Attente du résultat ..."
$maxWait = 120  # secondes
$elapsed = 0
$jobState = ""
while ($jobState -notin @("COMPLETED","FAILED","CANCELED")) {
  Start-Sleep -Seconds 2
  $elapsed += 2
  $statusResp = Invoke-RestMethod `
    -Uri "$baseUrl/api/v3/job/$jobId" `
    -Method GET `
    -Headers $headers
  $jobState = $statusResp.jobState
  Write-Host "   [$elapsed s] Statut : $jobState"
  if ($elapsed -ge $maxWait) { Write-Error "Timeout ($maxWait s) dépassé"; exit 1 }
}
if ($jobState -ne "COMPLETED") {
  Write-Error "Job terminé en erreur : $jobState"
  exit 1
}
$rowCount = $statusResp.rowCount
Write-Host "   $rowCount lignes disponibles"

# ── 4. FETCH RÉSULTATS (pagination) ──────────────────────────────────────────
Write-Host "[4/4] Téléchargement des données ..."
$allRows = @()
$offset  = 0
$pageSize = 500

while ($offset -lt $rowCount) {
  $pageResp = Invoke-RestMethod `
    -Uri "$baseUrl/api/v3/job/$jobId/results?offset=$offset&limit=$pageSize" `
    -Method GET `
    -Headers $headers
  $allRows += $pageResp.rows
  $offset  += $pageSize
  Write-Host "   $([math]::Min($offset,$rowCount)) / $rowCount lignes"
}
Write-Host "   Téléchargement terminé : $($allRows.Count) lignes"

# ── 5. TRANSFORMATION → FORMAT dataset.js ────────────────────────────────────
Write-Host "[5/5] Transformation en format DCRack Viz ..."

# Grouper par datacenter → rack
$dcMap = @{}
foreach ($row in $allRows) {
  $dcId   = ($row.datacenter -replace '\s+','-').ToLower()
  $dcName = $row.datacenter

  if (-not $dcMap.ContainsKey($dcId)) {
    $dcMap[$dcId] = @{
      id       = $dcId
      name     = $dcName
      zone     = ""       # non disponible dans ce dataset
      sousZone = ""
      pue      = 1.5
      racks    = @{}
    }
  }

  $rackId   = ($row.rack -replace '\s+','-').ToLower()
  $rackName = $row.rack

  if (-not $dcMap[$dcId].racks.ContainsKey($rackId)) {
    $cap = 48
    try { $cap = [int]$row.rack_capacity } catch {}
    $dcMap[$dcId].racks[$rackId] = @{
      id       = $rackId
      name     = $rackName
      rackType = "TYPE_" + $row.rack_type_id
      servers  = @()
      blocked  = @()
      reserved = @()
      _capU    = $cap
    }
  }

  # Chaque ligne = 1 serveur (on déduplique les multi-U par id_machine)
  $uSize = 1
  try { $uSize = [int]$row.u_size } catch {}

  # Dériver uStart depuis le port : "1/5" → 5, "5" → 5, "Ethernet1/5" → 5
  $uStart = 1
  if     ($row.port -match '/(\d+)$')  { try { $uStart = [int]$Matches[1] } catch {} }
  elseif ($row.port -match '^(\d+)$')  { try { $uStart = [int]$Matches[1] } catch {} }

  $srvId = 'srv-' + $row.id_machine
  $alreadyAdded = $dcMap[$dcId].racks[$rackId].servers | Where-Object { $_.id -eq $srvId }
  if (-not $alreadyAdded) {
    $dcMap[$dcId].racks[$rackId].servers += @{
      id      = $srvId
      name    = [string]$row.id_machine
      uStart  = $uStart
      heightU = $uSize
      port    = [string]$row.port
    }
  }
}

# ── 6. SERIALISATION JS ──────────────────────────────────────────────────────
function ToJsStr($s){
  $escaped = [string]$s -replace '\\','\\' -replace '"','\"'
  return '"' + $escaped + '"'
}
function JsLine($sb, $text){ [void]$sb.AppendLine($text) }

$sb = [System.Text.StringBuilder]::new()
$ts = Get-Date -Format 'yyyy-MM-dd HH:mm'
JsLine $sb ('// Genere automatiquement depuis Dremio -- ' + $ts)
JsLine $sb '// Source : CINO.Fleet.park_machine_rack_type_port_with_usize'
JsLine $sb 'var testDataGZ = ['

$dcList = @($dcMap.Values | Sort-Object name)
for ($dcIdx = 0; $dcIdx -lt $dcList.Count; $dcIdx++) {
  $dc = $dcList[$dcIdx]
  $isLastDc = ($dcIdx -eq ($dcList.Count - 1))
  JsLine $sb '  {'
  JsLine $sb ('    id:'         + (ToJsStr $dc.id)       + ',')
  JsLine $sb ('    name:'       + (ToJsStr $dc.name)     + ',')
  JsLine $sb ('    zone:'       + (ToJsStr $dc.zone)     + ',')
  JsLine $sb ('    sousZone:'   + (ToJsStr $dc.sousZone) + ',')
  JsLine $sb ('    pue:'        + $dc.pue                + ',')
  JsLine $sb '    racks:['

  $rackList = @($dc.racks.Values | Sort-Object name)
  for ($rIdx = 0; $rIdx -lt $rackList.Count; $rIdx++) {
    $rack = $rackList[$rIdx]
    $isLastR = ($rIdx -eq ($rackList.Count - 1))
    JsLine $sb '      {'
    JsLine $sb ('        id:'       + (ToJsStr $rack.id)       + ',')
    JsLine $sb ('        name:'     + (ToJsStr $rack.name)     + ',')
    JsLine $sb ('        rackType:' + (ToJsStr $rack.rackType) + ',')
    JsLine $sb '        servers:['

    $srvList = @($rack.servers | Sort-Object uStart)
    for ($sIdx = 0; $sIdx -lt $srvList.Count; $sIdx++) {
      $srv = $srvList[$sIdx]
      $comma = if ($sIdx -eq ($srvList.Count - 1)) { '' } else { ',' }
      $line = '          {id:' + (ToJsStr $srv.id) + ',name:' + (ToJsStr $srv.name) +
              ',uStart:' + $srv.uStart + ',heightU:' + $srv.heightU +
              ',port:' + (ToJsStr $srv.port) + '}' + $comma
      JsLine $sb $line
    }

    JsLine $sb '        ],'
    JsLine $sb '        blocked:[],'
    $rComma = if ($isLastR) { '' } else { ',' }
    JsLine $sb ('        reserved:[]')
    JsLine $sb ('      }' + $rComma)
  }

  JsLine $sb '    ]'
  $dcComma = if ($isLastDc) { '' } else { ',' }
  JsLine $sb ('  }' + $dcComma)
}
JsLine $sb '];'

# ── 7. ÉCRITURE FICHIER ───────────────────────────────────────────────────────
$outPath = Join-Path (Split-Path $MyInvocation.MyCommand.Path) $OutFile
$sb.ToString() | Set-Content -Path $outPath -Encoding UTF8
$size = [math]::Round((Get-Item $outPath).Length / 1KB, 1)
Write-Host ""
Write-Host "✅ Fichier généré : $outPath ($size Ko)"
Write-Host "   $($allRows.Count) serveurs / $($dcMap.Count) datacentres"
Write-Host ""
Write-Host "👉 Pour l'utiliser dans DCRack Viz :"
Write-Host "   Remplacez data\dataset.js par data\dataset-dremio.js"
Write-Host "   ou renommez : Rename-Item data\dataset-dremio.js data\dataset.js"
