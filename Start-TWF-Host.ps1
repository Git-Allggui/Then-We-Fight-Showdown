param(
  [string]$WorkerUrl = "https://twf-host-bridge.gsr-pessoal-ct.workers.dev",
  [string]$HostPin = $env:TWF_HOST_PIN
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

$cfCmd = Get-Command cloudflared -ErrorAction SilentlyContinue
$cfExe = if ($cfCmd) { $cfCmd.Source } else {
  @("C:\Program Files (x86)\cloudflared\cloudflared.exe", "C:\Program Files\cloudflared\cloudflared.exe") |
    Where-Object { Test-Path $_ } | Select-Object -First 1
}
if (-not $cfExe) { throw "cloudflared.exe nao encontrado." }

$logPath = Join-Path $env:TEMP "twf-cloudflared.log"
if (Test-Path $logPath) { Remove-Item $logPath -Force }

function Publish-HostState {
  param(
    [bool]$Online,
    [string]$Url
  )

  $headers = @{ "Content-Type" = "application/json" }
  if ($HostPin) {
    $headers["X-Host-Pin"] = $HostPin
  }

  $endpoint = if ($Online) { "$WorkerUrl/host" } else { "$WorkerUrl/offline" }
  $payloadObj = @{
    online    = $Online
    url       = $Url
    host      = $env:COMPUTERNAME
    updatedAt = (Get-Date).ToUniversalTime().ToString("o")
  }
  $body = $payloadObj | ConvertTo-Json

  for ($attempt = 1; $attempt -le 3; $attempt++) {
    try {
      Invoke-RestMethod -Uri $endpoint -Method Post -Headers $headers -Body $body -TimeoutSec 15 | Out-Null
      return
    } catch {
      if ($attempt -lt 3) {
        Start-Sleep -Milliseconds 600
      } else {
        throw
      }
    }
  }
}

$serverProc = $null
$tunnelProc = $null

try {
  Write-Host "Preparando ambiente e iniciando o Showdown..."
  $serverCmd = 'fnm env --use-on-cd | Out-String | Invoke-Expression; node pokemon-showdown start --no-security'
  $serverProc = Start-Process -FilePath "powershell" -ArgumentList "-NoProfile -ExecutionPolicy Bypass -Command `"$serverCmd`"" -WorkingDirectory $repoRoot -PassThru

  Start-Sleep -Seconds 3

  Write-Host "Abrindo tunel temporario Cloudflare na porta 8000..."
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
    throw "Nao foi possivel capturar a URL trycloudflare.com. Verifique $logPath."
  }

  Write-Host "Tunel ativo: $tunnelUrl"
  Publish-HostState -Online $true -Url $tunnelUrl
  Write-Host "Host publicado via Worker. Mantenha esta janela aberta enquanto jogam (Ctrl+C para encerrar)."

  while (-not $serverProc.HasExited -and -not $tunnelProc.HasExited) {
    Start-Sleep -Seconds 5
  }
} finally {
  Write-Host "Encerrando sessao e marcando host offline..."
  try {
    Publish-HostState -Online $false -Url ""
  } catch {
    Write-Warning "Nao foi possivel marcar o host como offline ao sair: $($_.Exception.Message)"
  }
  if ($tunnelProc -and -not $tunnelProc.HasExited) { Stop-Process -Id $tunnelProc.Id -Force -ErrorAction SilentlyContinue }
  if ($serverProc -and -not $serverProc.HasExited) { Stop-Process -Id $serverProc.Id -Force -ErrorAction SilentlyContinue }
}
