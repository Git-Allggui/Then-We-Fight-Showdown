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

function Get-LiveHostSha {
  param(
    [hashtable]$Headers,
    [string]$ApiUrl,
    [string]$BranchName
  )

  for ($attempt = 1; $attempt -le 3; $attempt++) {
    try {
      $existing = Invoke-RestMethod -Uri "${ApiUrl}?ref=$BranchName" -Headers $Headers -Method Get -TimeoutSec 15
      if ($existing -and $existing.sha) {
        return $existing.sha
      }
    } catch {
      if ($attempt -lt 3) {
        Start-Sleep -Milliseconds 600
      } else {
        Write-Warning "Falha ao obter o sha atual de live-host.json: $($_.Exception.Message)"
      }
    }
  }
  return $null
}

function Update-LiveHostJson {
  param(
    [bool]$Online,
    [string]$Url,
    [switch]$RequireSha
  )

  $apiUrl = "https://api.github.com/repos/$RepoOwner/$RepoName/contents/live-host.json"
  $headers = @{
    Authorization          = "Bearer $Token"
    Accept                 = "application/vnd.github+json"
    "X-GitHub-Api-Version" = "2022-11-28"
    "User-Agent"           = "TWF-Host-Launcher"
  }

  $sha = Get-LiveHostSha -Headers $headers -ApiUrl $apiUrl -BranchName $Branch
  if (-not $sha -and $RequireSha) {
    throw "Nao foi possivel obter o sha atual de live-host.json para atualizar com seguranca."
  }
  if (-not $sha) {
    Write-Warning "Pulando atualizacao de live-host.json (online=$Online) porque o sha nao foi encontrado."
    return
  }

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
    sha     = $sha
  }

  Invoke-RestMethod -Uri $apiUrl -Headers $headers -Method Put -Body ($body | ConvertTo-Json) -ContentType "application/json" -TimeoutSec 15 | Out-Null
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
  Update-LiveHostJson -Online $true -Url $tunnelUrl -RequireSha
  Write-Host "live-host.json atualizado. Mantenha esta janela aberta enquanto jogam (Ctrl+C para encerrar)."

  while (-not $serverProc.HasExited -and -not $tunnelProc.HasExited) {
    Start-Sleep -Seconds 5
  }
} finally {
  Write-Host "Encerrando sessao e limpando live-host.json..."
  try {
    Update-LiveHostJson -Online $false -Url ""
  } catch {
    Write-Warning "Nao foi possivel limpar live-host.json ao sair: $($_.Exception.Message)"
  }
  if ($tunnelProc -and -not $tunnelProc.HasExited) { Stop-Process -Id $tunnelProc.Id -Force -ErrorAction SilentlyContinue }
  if ($serverProc -and -not $serverProc.HasExited) { Stop-Process -Id $serverProc.Id -Force -ErrorAction SilentlyContinue }
}
