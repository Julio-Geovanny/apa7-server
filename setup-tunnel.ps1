# APA7 - Configuración de Cloudflare Tunnel
# Requisito: Descargar cloudflared desde https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/
#           o con winget: winget install --id Cloudflare.cloudflared

param(
    [string]$Action = "start",
    [string]$Port = "3456"
)

function Test-Cloudflared {
    try {
        $null = Get-Command cloudflared -ErrorAction Stop
        return $true
    } catch {
        return $false
    }
}

function Install-Cloudflared {
    Write-Host "Instalando cloudflared..." -ForegroundColor Yellow
    
    # Probar con winget primero
    $winget = Get-Command winget -ErrorAction SilentlyContinue
    if ($winget) {
        winget install --id Cloudflare.cloudflared -e
        if ($?) { return $true }
    }
    
    # Descargar manualmente
    $url = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"
    $output = "$env:LOCALAPPDATA\cloudflared\cloudflared.exe"
    New-Item -ItemType Directory -Force -Path "$env:LOCALAPPDATA\cloudflared" | Out-Null
    
    Write-Host "Descargando cloudflared desde $url ..." -ForegroundColor Yellow
    Invoke-WebRequest -Uri $url -OutFile $output
    
    if (Test-Path $output) {
        [Environment]::SetEnvironmentVariable("Path", "$env:Path;$env:LOCALAPPDATA\cloudflared", "User")
        Write-Host "cloudflared instalado en $output" -ForegroundColor Green
        return $true
    }
    
    Write-Host "ERROR: No se pudo instalar cloudflared. Descargalo manualmente de:" -ForegroundColor Red
    Write-Host "  https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/" -ForegroundColor Red
    return $false
}

function Start-Tunnel {
    param([string]$port)
    
    if (-not (Test-Cloudflared)) {
        $ok = Install-Cloudflared
        if (-not $ok) { return }
    }
    
    $serverUrl = "http://localhost:$port"
    Write-Host "Iniciando servidor local en $serverUrl ..." -ForegroundColor Green
    Write-Host ""
    Write-Host "============================================" -ForegroundColor Cyan
    Write-Host "  Tunnel URL (compartir con la app):" -ForegroundColor Cyan
    Write-Host "  (aparecerá después de conectar)" -ForegroundColor Yellow
    Write-Host "============================================" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "Presiona Ctrl+C para detener el tunnel" -ForegroundColor Gray
    Write-Host ""
    
    cloudflared tunnel --url $serverUrl
}

function Show-Status {
    if (Test-Cloudflared) {
        Write-Host "✓ cloudflared instalado" -ForegroundColor Green
        $ver = & cloudflared --version
        Write-Host "  Versión: $ver" -ForegroundColor Gray
    } else {
        Write-Host "✗ cloudflared NO instalado" -ForegroundColor Red
        Write-Host "  Ejecuta: .\setup-tunnel.ps1 -Action install" -ForegroundColor Yellow
    }
}

switch ($Action.ToLower()) {
    "install" { Install-Cloudflared }
    "start" { Start-Tunnel -port $Port }
    "status" { Show-Status }
    default {
        Write-Host "Uso: .\setup-tunnel.ps1 -Action [install|start|status] [-Port 3456]" -ForegroundColor White
    }
}
