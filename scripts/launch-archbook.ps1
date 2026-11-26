param([switch] $NoBrowser)
$ErrorActionPreference = 'Stop'
$archbookRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot 'app'))
$archbookPort = 4173
$archbookListener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $archbookPort)
$archbookMime = @{
  '.html' = 'text/html; charset=utf-8'
  '.js' = 'text/javascript; charset=utf-8'
  '.css' = 'text/css; charset=utf-8'
  '.json' = 'application/json'
  '.webmanifest' = 'application/manifest+json'
  '.wasm' = 'application/wasm'
  '.svg' = 'image/svg+xml'
  '.png' = 'image/png'
}
$archbookListener.Start()
try {
  $archbookUrl = "http://localhost:$archbookPort/"
  Write-Host "Archbook is available at $archbookUrl (Ctrl+C stops the launcher)."
  if (!$NoBrowser) { Start-Process $archbookUrl }
  while ($true) {
    $client = $archbookListener.AcceptTcpClient()
    try {
      $client.ReceiveTimeout = 3000
      $stream = $client.GetStream()
      $reader = [System.IO.StreamReader]::new($stream)
      $request = $reader.ReadLine()
      if (!$request) { continue }
      do { $line = $reader.ReadLine() } while ($line)
      $status = '404 Not Found'
      $mime = 'text/plain'
      $data = [System.Text.Encoding]::UTF8.GetBytes('Not found')
      if ($request -match '^GET (/[^ ]*) HTTP/') {
        $relative = [System.Uri]::UnescapeDataString(($Matches[1] -split '\?', 2)[0]).TrimStart('/')
        if (!$relative) { $relative = 'index.html' }
        $path = [System.IO.Path]::GetFullPath((Join-Path $archbookRoot $relative))
        if ($path.StartsWith($archbookRoot + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase) -and [System.IO.File]::Exists($path)) {
          $status = '200 OK'
          $extension = [System.IO.Path]::GetExtension($path)
          $mime = $archbookMime[$extension]
          if (!$mime) { $mime = 'application/octet-stream' }
          $data = [System.IO.File]::ReadAllBytes($path)
        }
      }
      $headers = [System.Text.Encoding]::ASCII.GetBytes("HTTP/1.1 $status`r`nContent-Type: $mime`r`nContent-Length: $($data.Length)`r`nConnection: close`r`n`r`n")
      $stream.Write($headers, 0, $headers.Length)
      $stream.Write($data, 0, $data.Length)
    } catch [System.IO.IOException] {
      # Chromium may abandon speculative connections.
    } finally {
      $client.Dispose()
    }
  }
} finally {
  $archbookListener.Stop()
}
