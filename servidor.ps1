# ARGOS no computador sem Python: um servidor local (PowerShell, já vem no Windows) da pasta "site" e o navegador
# aberto na Central. Precisa de internet para o satélite, as fontes e o Leaflet. Para parar: feche a janela.
$ErrorActionPreference = 'Stop'
$aqui = Split-Path -Parent $MyInvocation.MyCommand.Path
$site = Join-Path $aqui 'site'
if (-not (Test-Path (Join-Path $site 'index.html'))) { Write-Host 'Nao achei a pasta "site" ao lado deste arquivo (descompacte o zip inteiro).'; Read-Host 'Enter para sair'; exit 1 }
$tipos = @{
  '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.mjs' = 'text/javascript; charset=utf-8'
  '.css' = 'text/css; charset=utf-8'; '.json' = 'application/json; charset=utf-8'; '.txt' = 'text/plain; charset=utf-8'
  '.md' = 'text/plain; charset=utf-8'; '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'
  '.webp' = 'image/webp'; '.ico' = 'image/x-icon'; '.webmanifest' = 'application/manifest+json'; '.pdf' = 'application/pdf'
  '.kmz' = 'application/vnd.google-earth.kmz'; '.kml' = 'application/vnd.google-earth.kml+xml'; '.zip' = 'application/zip'
  '.xlsx' = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  '.docx' = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  '.woff2' = 'font/woff2'; '.woff' = 'font/woff'; '.csv' = 'text/csv; charset=utf-8'; '.wasm' = 'application/wasm'
}
$raiz = [System.IO.Path]::GetFullPath($site)
$ouvinte = $null
foreach ($porta in 8766,8790,8791,8792,8793,8794) {
  $l = New-Object System.Net.HttpListener
  $l.Prefixes.Add("http://localhost:$porta/")
  try { $l.Start(); $ouvinte = $l; break } catch { $l.Close() }
}
if (-not $ouvinte) { Write-Host 'Nenhuma porta livre na 8766 nem 8790-8794.'; Read-Host 'Enter para sair'; exit 1 }
$url = "http://localhost:$porta/central/"
Write-Host "ARGOS rodando em $url"
Write-Host 'Deixe esta janela aberta enquanto usa. Para parar: feche a janela.'
Start-Process $url
while ($ouvinte.IsListening) {
  $ctx = $ouvinte.GetContext()
  $req = $ctx.Request; $res = $ctx.Response
  try {
    $rel = [System.Uri]::UnescapeDataString($req.Url.AbsolutePath).TrimStart('/')
    $arq = [System.IO.Path]::GetFullPath((Join-Path $raiz ($rel -replace '/', '\')))
    if (-not $arq.StartsWith($raiz, [System.StringComparison]::OrdinalIgnoreCase)) { $res.StatusCode = 403; $res.Close(); continue }
    if (Test-Path -LiteralPath $arq -PathType Container) {
      if (-not $req.Url.AbsolutePath.EndsWith('/')) {   # pasta sem a barra: os caminhos relativos da página precisam dela
        $res.StatusCode = 301; $res.RedirectLocation = $req.Url.AbsolutePath + '/' + $req.Url.Query; $res.Close(); continue
      }
      $arq = Join-Path $arq 'index.html'
    }
    if (-not (Test-Path -LiteralPath $arq -PathType Leaf)) { $res.StatusCode = 404; $res.Close(); continue }
    $ext = [System.IO.Path]::GetExtension($arq).ToLower()
    $res.ContentType = if ($tipos.ContainsKey($ext)) { $tipos[$ext] } else { 'application/octet-stream' }
    $res.Headers.Add('Cache-Control', 'no-cache')
    $bytes = [System.IO.File]::ReadAllBytes($arq)
    $res.ContentLength64 = $bytes.Length
    if ($req.HttpMethod -ne 'HEAD') { $res.OutputStream.Write($bytes, 0, $bytes.Length) }
    $res.Close()
  } catch {
    try { $res.StatusCode = 500; $res.Close() } catch { }
  }
}
