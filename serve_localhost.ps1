# OptiShade FX - Lightweight Zero-Dependency Localhost Server (Windows 10 / 11)
# Uses built-in .NET HttpListener (No Node.js, npm, or Python required)
param (
    [int]$Port = 3000
)

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $scriptDir

# Check if dist directory exists, otherwise fallback to root
$webRoot = $scriptDir
if (Test-Path "$scriptDir\dist\index.html") {
    $webRoot = "$scriptDir\dist"
} elseif (Test-Path "$scriptDir\index.html") {
    $webRoot = $scriptDir
}

Write-Host "==============================================================================" -ForegroundColor Green
Write-Host "          OPTISHADE FX - STANDALONE LOCALHOST WEB SERVER" -ForegroundColor Green
Write-Host "==============================================================================" -ForegroundColor White
Write-Host " [STATUS] Serving from: $webRoot" -ForegroundColor Gray
Write-Host " [PORT]   http://localhost:$Port" -ForegroundColor Cyan
Write-Host "==============================================================================" -ForegroundColor White

$mimeTypes = @{
    ".html" = "text/html; charset=utf-8"
    ".htm"  = "text/html; charset=utf-8"
    ".js"   = "application/javascript"
    ".mjs"  = "application/javascript"
    ".css"  = "text/css"
    ".json" = "application/json"
    ".png"  = "image/png"
    ".jpg"  = "image/jpeg"
    ".jpeg" = "image/jpeg"
    ".svg"  = "image/svg+xml"
    ".ico"  = "image/x-icon"
    ".woff" = "font/woff"
    ".woff2"= "font/woff2"
    ".ttf"  = "font/ttf"
    ".wasm" = "application/wasm"
}

try {
    $listener = New-Object System.Net.HttpListener
    $prefix = "http://localhost:$Port/"
    $listener.Prefixes.Add($prefix)
    $listener.Start()
    Write-Host "[ONLINE] Web Studio server listening on $prefix" -ForegroundColor Green
    Write-Host "Press Ctrl+C or close this window to stop the server.`n" -ForegroundColor Yellow
} catch {
    Write-Host "[ERROR] Failed to start HTTP listener on port $Port." -ForegroundColor Red
    Write-Host "Details: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

try {
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response

        $urlPath = $request.Url.AbsolutePath.TrimStart('/')
        if ([string]::IsNullOrWhiteSpace($urlPath) -or $urlPath -eq "/") {
            $urlPath = "index.html"
        }

        # Resolve local file path
        $localPath = Join-Path $webRoot ($urlPath -replace '/', '\')

        # SPA Fallback: if file doesn't exist and not an asset request, serve index.html
        if (!(Test-Path $localPath) -and !(Test-Path "$webRoot\$urlPath")) {
            $localPath = Join-Path $webRoot "index.html"
        }

        if (Test-Path $localPath -PathType Leaf) {
            $ext = [System.IO.Path]::GetExtension($localPath).ToLower()
            $contentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { "application/octet-stream" }
            $response.ContentType = $contentType

            # Allow local origin CORS
            $response.Headers.Add("Access-Control-Allow-Origin", "*")
            $response.Headers.Add("Cache-Control", "no-cache")

            $bytes = [System.IO.File]::ReadAllBytes($localPath)
            $response.ContentLength64 = $bytes.Length
            $response.OutputStream.Write($bytes, 0, $bytes.Length)
            $response.StatusCode = 200
        } else {
            $response.StatusCode = 404
            $errBytes = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
            $response.OutputStream.Write($errBytes, 0, $errBytes.Length)
        }

        $response.Close()
    }
} catch {
    # Terminated cleanly on exit
} finally {
    if ($listener.IsListening) {
        $listener.Stop()
        $listener.Close()
    }
}
