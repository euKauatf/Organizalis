# Abre o Organizalis sem comandos: sobe o PostgreSQL (se precisar), o front (Vite)
# e o app desktop, que já sobe a API em Rust. A API Python só serve Estudos, que
# está desligado: ao religar, ela precisa voltar a subir aqui.

$raiz = Split-Path -Parent $PSScriptRoot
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
# Com os dados na nuvem, o PostgreSQL daqui não faz falta. Se fizer, o app avisa.
Esperar-Porta 5432 3 | Out-Null

if (-not (Porta-Ouvida 5173)) {
    Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', 'npm run dev -- --port 5173 --strictPort' `
        -WorkingDirectory (Join-Path $raiz 'app') -WindowStyle Hidden
}

if (-not (Esperar-Porta 5173 60)) {
    Avisar 'O front não subiu a tempo. Abra o atalho de novo em alguns segundos.'
    exit 1
}

$janelaAberta = Get-Process -Name 'app' -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -eq $app -and $_.MainWindowTitle -eq 'Organizalis' }
if (-not $janelaAberta) {
    Start-Process -FilePath $app -WorkingDirectory (Split-Path -Parent $app) -WindowStyle Hidden
}
