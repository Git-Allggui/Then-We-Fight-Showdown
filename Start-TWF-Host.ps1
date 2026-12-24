param(
  [string]$RepoOwner = "Git-Allggui",
  [string]$RepoName = "Then-We-Fight-Showdown",
  [string]$Branch = "main",
  [string]$Token = $env:GITHUB_HOST_TOKEN
)

$ErrorActionPreference = "Stop"

if (-not $Token) {
  throw "Define GITHUB_HOST_TOKEN nas variaveis de ambiente antes de executar."
}

$repoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

$cfCmd = Get-Command cloudflared -ErrorAction SilentlyContinue
$cfExe = if ($cfCmd) { $cfCmd.Source } else {
  @("C:\Program Files (x86)\cloudflared\cloudflared.exe", "C:\Program Files\cloudflared\cloudflared.exe") |
    Where-Object { Test-Path $_ } | Select-Object -First 1
}
if (-not $cfExe) { throw "cloudflared.exe nao encontrado." }

$logPath = Join-Path $env:TEMP "twf-cloudflared.log"
if (Test-Path $logPath) { Remove-Item $logPath -Force }

function Update-LiveHostJson([bool]$Online, [string]$Url) {
  $apiUrl = "https://api.github.com/repos/$RepoOwner/$RepoName/contents/live-host.json"
  $headers = @{
    Authorization = "Bearer $Token"
    Accept        = "application/vnd.github+json"
    "User-Agent"  = "TWF-Host-Launcher"
  }

  $sha = $null
  try {
    $existing = Invoke-RestMethod -Uri "$apiUrl?ref=$Branch" -Headers $headers -Method Get
    $sha = $existing.sha
  } catch { }

  $payloadObj = @{
    online    = $Online
    url       = $Url
    updatedAt = (Get-Date).ToUniversalTime().ToString("o")
  }
  $jsonUtf8 = ($payloadObj | ConvertTo-Json -Compress)
  $base64 = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($jsonUtf8))

  $body = @{
    message = "chore: update live-host.json (online=$Online)"
    content = $base64
    branch  = $Branch
  }
  if ($sha) { $body.sha = $sha }

  Invoke-RestMethod -Uri $apiUrl -Headers $headers -Method Put -Body ($body | ConvertTo-Json) | Out-Null
}

$serverProc = $null
$tunnelProc = $null

try {
  Write-Host "A preparar ambiente e a iniciar o Showdown..."
  $serverCmd = 'fnm env --use-on-cd | Out-String | Invoke-Expression; node pokemon-showdown start --no-security'
  $serverProc = Start-Process -FilePath "powershell" -ArgumentList "-NoProfile -ExecutionPolicy Bypass -Command `"$serverCmd`"" -WorkingDirectory $repoRoot -PassThru

  Start-Sleep -Seconds 3

  Write-Host "A abrir tunel temporario Cloudflare na porta 8000..."
  $tunnelProc = Start-Process -FilePath $cfExe -ArgumentList "tunnel --url http://127.0.0.1:8000 --no-autoupdate" -RedirectStandardError $logPath -PassThru

  $tunnelUrl = $null
  for ($i = 0; $i -lt 50; $i++) {
    Start-Sleep -Milliseconds 500
    if (Test-Path $logPath) {
      $content = Get-Content $logPath -Raw -ErrorAction SilentlyContinue
      if ($content -match "https://[a-z0-9-]+\.trycloudflare\.com") {
        $tunnelUrl = $Matches[0]
        break
      }
    }
  }

  if (-not $tunnelUrl) {
    throw "Nao foi possivel capturar a URL trycloudflare.com. Verifica $logPath."
  }

  Write-Host "Tunel ativo: $tunnelUrl"
  Update-LiveHostJson -Online $true -Url $tunnelUrl
  Write-Host "live-host.json atualizado. Mantem esta janela aberta enquanto jogam (Ctrl+C para encerrar)."

  while (-not $serverProc.HasExited -and -not $tunnelProc.HasExited) {
    Start-Sleep -Seconds 5
  }
} finally {
  Write-Host "A encerrar sessao e a limpar live-host.json..."
  try { Update-LiveHostJson -Online $false -Url "" } catch { }
  if ($tunnelProc -and -not $tunnelProc.HasExited) { Stop-Process -Id $tunnelProc.Id -Force }
  if ($serverProc -and -not $serverProc.HasExited) { Stop-Process -Id $serverProc.Id -Force }
}
