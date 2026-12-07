# Quick checks for the optional SearXNG Compose profile.
# Usage: .\scripts\smoke-searxng.ps1 [-Port 8888] [-FromAppContainer]

param(
    [int] $Port = $(if ($env:SEARXNG_PORT) { [int]$env:SEARXNG_PORT } else { 8888 }),
    [switch] $FromAppContainer
)

$ErrorActionPreference = "Stop"
$q = [uri]::EscapeDataString("alpharouter")
$url = "http://127.0.0.1:$Port/search?q=$q&format=json"

if ($FromAppContainer) {
    docker compose exec alpha-router python -c @"
import urllib.request
r = urllib.request.urlopen('http://searxng:8080/search?q=test&format=json', timeout=20)
print(r.read()[:400].decode('utf-8', 'replace'))
"@
    exit $LASTEXITCODE
}

$response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 30
if ($response.Content -notmatch '"results"') {
    Write-Error "SearXNG JSON response missing results key. First bytes: $($response.Content.Substring(0, [Math]::Min(200, $response.Content.Length)))"
}
Write-Host "OK: SearXNG returned JSON with results at $url"