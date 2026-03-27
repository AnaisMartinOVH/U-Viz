param(
  [int]$Port = 8080
)

$rootPath = Split-Path -Parent $MyInvocation.MyCommand.Path
$listener = New-Object System.Net.HttpListener
$prefix = "http://localhost:$Port/"
$listener.Prefixes.Add($prefix)

function Get-ContentType {
  param([string]$Path)

  switch ([System.IO.Path]::GetExtension($Path).ToLowerInvariant()) {
    ".html" { "text/html; charset=utf-8" }
    ".js" { "application/javascript; charset=utf-8" }
    ".mjs" { "application/javascript; charset=utf-8" }
    ".css" { "text/css; charset=utf-8" }
    ".json" { "application/json; charset=utf-8" }
    ".png" { "image/png" }
    ".jpg" { "image/jpeg" }
    ".jpeg" { "image/jpeg" }
    ".svg" { "image/svg+xml" }
    ".ico" { "image/x-icon" }
    default { "application/octet-stream" }
  }
}

try {
  $listener.Start()
  Write-Host "Serveur démarré sur $prefix"
  Write-Host "Racine: $rootPath"
  Write-Host "Ctrl+C pour arrêter"

  # HttpClient for Dremio proxy (reused across requests)
  Add-Type -AssemblyName System.Net.Http
  $httpClient = [System.Net.Http.HttpClient]::new()
  $httpClient.Timeout = [TimeSpan]::FromSeconds(300)

  while ($listener.IsListening) {
    $context = $listener.GetContext()
    $req     = $context.Request
    $resp    = $context.Response

    # ── API : sauvegarder mapping-network-u.json ─────────────────────────────
    if ($req.Url.AbsolutePath -eq '/api/save-mapping' -and $req.HttpMethod -eq 'POST') {
      try {
        $body = [System.IO.StreamReader]::new($req.InputStream).ReadToEnd()
        $mappingFile = Join-Path $rootPath 'mapping-network-u.json'
        # Valider JSON
        $parsed = $body | ConvertFrom-Json
        [System.IO.File]::WriteAllText($mappingFile, $body, [System.Text.Encoding]::UTF8)
        $resp.StatusCode  = 200
        $resp.ContentType = 'text/plain; charset=utf-8'
        $ok = [Text.Encoding]::UTF8.GetBytes('OK')
        $resp.OutputStream.Write($ok, 0, $ok.Length)
      } catch {
        $resp.StatusCode = 500
        $err = [Text.Encoding]::UTF8.GetBytes("Erreur save-mapping: $_")
        $resp.OutputStream.Write($err, 0, $err.Length)
      }
      $resp.Close()
      continue
    }

    # ── API : régénérer le dataset ────────────────────────────────────────────
    if ($req.Url.AbsolutePath -eq '/api/regen-dataset' -and $req.HttpMethod -eq 'POST') {
      try {
        $body   = [System.IO.StreamReader]::new($req.InputStream).ReadToEnd()
        $params = $body | ConvertFrom-Json
        $typeId = $params.typeId  # null = tout régénérer

        $script1 = Join-Path $rootPath 'generate-all-dataset.ps1'
        $script2 = Join-Path $rootPath 'generate-unknown-dataset.ps1'

        $output = ''

        # Régénérer dataset principal
        $output += "=== generate-all-dataset.ps1 ===`n"
        $result1 = & powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $script1 2>&1
        $output += ($result1 -join "`n") + "`n"

        # Régénérer unknown-racks.js
        $output += "`n=== generate-unknown-dataset.ps1 ===`n"
        $result2 = & powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $script2 2>&1
        $output += ($result2 -join "`n") + "`n"

        $resp.StatusCode  = 200
        $resp.ContentType = 'text/plain; charset=utf-8'
        $outBytes = [Text.Encoding]::UTF8.GetBytes($output)
        $resp.OutputStream.Write($outBytes, 0, $outBytes.Length)
      } catch {
        $resp.StatusCode = 500
        $err = [Text.Encoding]::UTF8.GetBytes("Erreur regen-dataset: $_")
        $resp.OutputStream.Write($err, 0, $err.Length)
      }
      $resp.Close()
      continue
    }

    # ── DREMIO PROXY ──────────────────────────────────────────────────────────
    # Browser calls /dremio-proxy/<dremio-host>/<path>
    # e.g. /dremio-proxy/dremio-prod-silver.ovh.tools/apiv2/login
    if ($req.Url.AbsolutePath -like '/dremio-proxy/*') {
      try {
        # Strip /dremio-proxy/ prefix → reconstruct target URL
        $stripped   = $req.Url.AbsolutePath.Substring('/dremio-proxy/'.Length)
        $query      = if ($req.Url.Query) { $req.Url.Query } else { '' }
        $targetUrl  = 'https://' + $stripped + $query

        # Build proxy request
        $proxyReq = [System.Net.Http.HttpRequestMessage]::new(
          [System.Net.Http.HttpMethod]::new($req.HttpMethod),
          $targetUrl
        )

        # Forward headers (except Host)
        foreach ($hName in $req.Headers.AllKeys) {
          if ($hName -eq 'Host' -or $hName -eq 'Content-Length') { continue }
          try { [void]$proxyReq.Headers.TryAddWithoutValidation($hName, $req.Headers[$hName]) } catch {}
        }

        # Forward body for POST/PUT
        if ($req.HasEntityBody) {
          $bodyBytes = [System.IO.MemoryStream]::new()
          $req.InputStream.CopyTo($bodyBytes)
          $proxyReq.Content = [System.Net.Http.ByteArrayContent]::new($bodyBytes.ToArray())
          $ct = $req.ContentType
          if ($ct) {
            try { $proxyReq.Content.Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::Parse($ct) } catch {}
          }
        }

        $proxyResp   = $httpClient.SendAsync($proxyReq).GetAwaiter().GetResult()
        $respBytes   = $proxyResp.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult()
        $respCt      = $proxyResp.Content.Headers.ContentType
        $ctStr       = if ($respCt) { $respCt.ToString() } else { 'application/octet-stream' }

        $resp.StatusCode  = [int]$proxyResp.StatusCode
        $resp.ContentType = $ctStr
        $resp.Headers.Add('Access-Control-Allow-Origin', '*')
        $resp.ContentLength64 = $respBytes.LongLength
        $resp.OutputStream.Write($respBytes, 0, $respBytes.Length)
      } catch {
        $resp.StatusCode = 502
        $errBytes = [Text.Encoding]::UTF8.GetBytes("Proxy error: $_")
        $resp.OutputStream.Write($errBytes, 0, $errBytes.Length)
      }
      $resp.Close()
      continue
    }

    # ── CORS pre-flight (OPTIONS) ─────────────────────────────────────────────
    if ($req.HttpMethod -eq 'OPTIONS') {
      $resp.StatusCode = 204
      $resp.Headers.Add('Access-Control-Allow-Origin', '*')
      $resp.Headers.Add('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS')
      $resp.Headers.Add('Access-Control-Allow-Headers', 'Content-Type,Authorization')
      $resp.Close()
      continue
    }

    # ── STATIC FILES ──────────────────────────────────────────────────────────
    $requestPath = $req.Url.AbsolutePath.TrimStart('/')

    if ([string]::IsNullOrWhiteSpace($requestPath)) {
      $requestPath = "index.html"
    }

    $decodedPath = [Uri]::UnescapeDataString($requestPath)
    $safePath = $decodedPath -replace '/', [IO.Path]::DirectorySeparatorChar
    $fullPath = Join-Path $rootPath $safePath

    if ((Test-Path $fullPath -PathType Container)) {
      $fullPath = Join-Path $fullPath "index.html"
    }

    $resolvedRoot = [IO.Path]::GetFullPath($rootPath)
    $resolvedTarget = [IO.Path]::GetFullPath($fullPath)

    if (-not $resolvedTarget.StartsWith($resolvedRoot, [StringComparison]::OrdinalIgnoreCase)) {
      $resp.StatusCode = 403
      $buffer = [Text.Encoding]::UTF8.GetBytes("Forbidden")
      $resp.OutputStream.Write($buffer, 0, $buffer.Length)
      $resp.Close()
      continue
    }

    if (-not (Test-Path $resolvedTarget -PathType Leaf)) {
      $resp.StatusCode = 404
      $buffer = [Text.Encoding]::UTF8.GetBytes("Not Found")
      $resp.OutputStream.Write($buffer, 0, $buffer.Length)
      $resp.Close()
      continue
    }

    $bytes = [IO.File]::ReadAllBytes($resolvedTarget)
    $resp.StatusCode = 200
    $resp.ContentType = Get-ContentType -Path $resolvedTarget
    $resp.ContentLength64 = $bytes.LongLength
    $resp.OutputStream.Write($bytes, 0, $bytes.Length)
    $resp.Close()
  }
}
finally {
  if ($listener.IsListening) {
    $listener.Stop()
  }
  $listener.Close()
  if ($httpClient) { $httpClient.Dispose() }
}
