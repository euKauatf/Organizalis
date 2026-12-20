# Abre o Organizalis sem comandos: sobe o PostgreSQL (se precisar), a API Python,
# o front (Vite) e o app desktop, que já sobe a API da Agenda em Rust.

$raiz = Split-Path -Parent $PSScriptRoot
$pythonApi = Join-Path $raiz 'api\venv\Scripts\python.exe'
$app = Join-Path $raiz 'desktop\src-tauri\target\debug\app.exe'

Add-Type -AssemblyName System.Windows.Forms

function Porta-Ouvida([int]$porta) {
    [bool](Get-NetTCPConnection -LocalPort $porta -State Listen -ErrorAction SilentlyContinue)
}

function Esperar-Porta([int]$porta, [int]$segundos) {
    for ($i = 0; $i -lt $segundos; $i++) {
        if (Porta-Ouvida $porta) { return $true }
        Start-Sleep -Seconds 1
    }
    return $false
}

function Avisar([string]$texto) {
    [System.Windows.Forms.MessageBox]::Show($texto, 'Organizalis', 'OK', 'Warning') | Out-Null
}

$servico = Get-Service -Name 'postgresql-x64-18' -ErrorAction SilentlyContinue
if ($servico -and $servico.Status -ne 'Running') {
    try { Start-Service -Name 'postgresql-x64-18' -ErrorAction Stop } catch { }
}
if (-not (Esperar-Porta 5432 3)) {
    Avisar 'O PostgreSQL não está rodando. Inicie o serviço postgresql-x64-18 em Serviços do Windows e abra o atalho de novo.'
    exit 1
}

if (-not (Porta-Ouvida 8000)) {
    Start-Process -FilePath $pythonApi -ArgumentList '-m', 'uvicorn', 'main:app', '--port', '8000', '--reload' `
        -WorkingDirectory (Join-Path $raiz 'api') -WindowStyle Hidden
}

if (-not (Porta-Ouvida 5173)) {
    Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', 'npm run dev -- --port 5173 --strictPort' `
        -WorkingDirectory (Join-Path $raiz 'app') -WindowStyle Hidden
}

if (-not ((Esperar-Porta 8000 60) -and (Esperar-Porta 5173 60))) {
    Avisar 'A API ou o front não subiram a tempo. Abra o atalho de novo em alguns segundos.'
    exit 1
}

$jaAberto = Get-Process -Name 'app' -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -eq $app }
if (-not $jaAberto) {
    Start-Process -FilePath $app -WorkingDirectory (Split-Path -Parent $app) -WindowStyle Hidden
}
